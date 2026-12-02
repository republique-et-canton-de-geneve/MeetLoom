import type { Express } from "express";
import { z } from "zod";
import { createSession, newBlock } from "../shared/domain.js";
import { folderPathSchema } from "../shared/folders.js";
import type { SoundSettings, User } from "../shared/model.js";
import { parseRichText } from "../shared/richtext.js";
import { sessionInputSchema } from "../shared/validation.js";
import type { Database, Sql } from "./db.js";
import { recordSessionFolders } from "./folders.js";
import { fail, hashToken } from "./security.js";
import type { registerSharing } from "./sharing.js";
import { storedSession } from "./workspaces.js";

export const agendaImportPath = "/sessions/from-agenda";

const agendaInput = z
  .strictObject({
    requestId: z.uuid().transform((id) => id.toLowerCase()),
    title: z.string().trim().min(1).max(200),
    durationMinutes: z.number().int().min(1).max(1440),
    blocks: z
      .array(
        z.strictObject({
          title: z.string().trim().min(1).max(240),
          facilitator: z.string().trim().max(240).default(""),
          description: z
            .string()
            .max(30_000)
            .refine(
              (text) => !parseRichText(text),
              "Use a plain text description.",
            )
            .optional(),
        }),
      )
      .min(1)
      .max(1000),
    folder: folderPathSchema.optional(),
  })
  .refine((input) => input.durationMinutes * 60 >= input.blocks.length, {
    path: ["durationMinutes"],
    message: "Allow at least one second per agenda block.",
  });

interface ImportRow {
  session_id: string;
  share_id: string | null;
  payload_hash: string;
  deleted_at: string | null;
}

interface Dependencies {
  db: Database;
  defaultSound: () => Promise<SoundSettings>;
  sharing: Awaited<ReturnType<typeof registerSharing>>;
}

const concurrentImport = new Error("The agenda import was already recorded.");

export function installAgendaImport(
  app: Express,
  { db, defaultSound, sharing }: Dependencies,
) {
  app.post(`/api${agendaImportPath}`, async (request, response) => {
    const { requestId, ...input } = agendaInput.parse(request.body);
    const { id: ownerId, locale } = response.locals.user as User;
    const fingerprint = hashToken(JSON.stringify(input));
    const findImport = async (sql: Sql = db) =>
      (
        await sql.all<ImportRow>(
          "SELECT a.session_id,a.share_id,a.payload_hash,l.deleted_at FROM agenda_imports a LEFT JOIN session_lifecycle l ON l.session_id=a.session_id WHERE a.owner_id=$1 AND a.request_id=$2",
          [ownerId, requestId],
        )
      )[0];

    const respondWithExisting = async (entry: ImportRow) => {
      if (entry.payload_hash !== fingerprint)
        return fail(
          409,
          "AGENDA_IMPORT_CONFLICT",
          "This request already created a different agenda.",
        );
      const shareToken = await sharing.activeShareToken(
        entry.session_id,
        entry.share_id,
        ownerId,
      );
      if (!shareToken)
        return fail(
          409,
          "AGENDA_SHARE_UNAVAILABLE",
          "The original visitor link is no longer available.",
        );
      response.json({ sessionId: entry.session_id, shareToken });
    };

    const existing = await findImport();
    if (
      existing &&
      (!existing.deleted_at || existing.payload_hash !== fingerprint)
    )
      return respondWithExisting(existing);

    const session = createSession(ownerId, input.title, locale);
    session.folder = input.folder;
    session.sound = await defaultSound();
    const day = session.days[0];
    const totalSeconds = input.durationMinutes * 60;
    const seconds = Math.floor(totalSeconds / input.blocks.length);
    const remainder = totalSeconds % input.blocks.length;
    day.blocks = input.blocks.map((block, index) =>
      newBlock(locale, {
        ...block,
        duration: (seconds + Number(index < remainder)) / 60,
      }),
    );
    const payload = storedSession(sessionInputSchema.parse(session));

    try {
      const share = await db.transaction(async (sql) => {
        await recordSessionFolders(sql, undefined, session);
        if (existing) {
          // Trash, restore and removal all serialize on the same session row.
          const locked = await sql.run(
            "UPDATE sessions SET version=version WHERE id=$1 AND owner_id=$2",
            [existing.session_id, ownerId],
          );
          const current = await findImport(sql);
          if (
            !locked ||
            current?.session_id !== existing.session_id ||
            !current.deleted_at
          )
            throw concurrentImport;
        }
        await sql.run(
          "INSERT INTO sessions(id,owner_id,payload,version,updated_at) VALUES($1,$2,$3,$4,$5)",
          [session.id, ownerId, payload, session.version, session.updatedAt],
        );
        const link = await sharing.createShare(
          sql,
          session.id,
          { label: locale === "fr" ? "Agenda partagé" : "Shared agenda" },
          {
            enabled: true,
            mode: "visitor",
            dayIds: [day.id],
            pageIds: [],
            formIds: [],
            initialDayId: day.id,
            allowComments: false,
          },
        );
        const mapped = await sql.run(
          "INSERT INTO agenda_imports(owner_id,request_id,session_id,share_id,payload_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner_id,request_id) DO UPDATE SET session_id=excluded.session_id,share_id=excluded.share_id WHERE agenda_imports.session_id=$6 AND agenda_imports.payload_hash=excluded.payload_hash",
          [
            ownerId,
            requestId,
            session.id,
            link.id,
            fingerprint,
            existing?.session_id ?? null,
          ],
        );
        // Roll back the candidate session and share if a concurrent retry won.
        if (!mapped) throw concurrentImport;
        return link;
      });
      response
        .status(201)
        .json({ sessionId: session.id, shareToken: share.token });
    } catch (error) {
      if (error !== concurrentImport) throw error;
      const winner = await findImport();
      if (!winner || winner.deleted_at)
        return fail(409, "AGENDA_IMPORT_CONFLICT", "Retry the agenda import.");
      return respondWithExisting(winner);
    }
  });
}
