import type { Express } from "express";
import { z } from "zod";
import { createSession, newBlock } from "../shared/domain.js";
import { folderPathSchema } from "../shared/folders.js";
import type { Session, SoundSettings, User } from "../shared/model.js";
import { parseRichText } from "../shared/richtext.js";
import {
  dateSchema,
  idSchema,
  sessionInputSchema,
  timeSchema,
} from "../shared/validation.js";
import type { Database, Sql } from "./db.js";
import { recordSessionFolders } from "./folders.js";
import { fail, hashToken } from "./security.js";
import type { registerSharing } from "./sharing.js";
import {
  applyWorkspaceDefaults,
  storedSession,
  workspaceAccess,
} from "./workspaces.js";
import {
  agendaOrderInput,
  agendaOrderPath,
  applyAgendaOrder,
  sourceRevision,
  sourceUuid,
  updateReviewAgendas,
  type SaveOrderedAgenda,
} from "./agenda-order.js";

export const agendaImportPath = "/sessions/from-agenda";
export const agendaImportWorkspacesPath = `${agendaImportPath}/workspaces`;
export const agendaImportExistingPath = `${agendaImportPath}/existing`;

const minutes = z.number().int().min(1).max(1440);
const defaultStartModeInput = z.enum(["now", "planned"]).optional();
const agendaRequestId = z.uuid().transform((id) => id.toLowerCase());
const existingAgendaInput = z.strictObject({
  requestId: agendaRequestId,
  workspaceId: idSchema.optional(),
});
const agendaInput = z
  .strictObject({
    requestId: agendaRequestId,
    title: z.string().trim().min(1).max(200),
    durationMinutes: minutes,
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
          durationMinutes: minutes.optional(),
          sourceItemId: sourceUuid.optional(),
        }),
      )
      .min(1)
      .max(1000),
    folder: folderPathSchema.optional(),
    workspaceId: idSchema.optional(),
    startTime: timeSchema.optional(),
    date: dateSchema.optional(),
    sourceReviewId: sourceUuid.optional(),
    sourceRevision: sourceRevision.optional(),
  })
  .transform((input, context) => {
    const linked = input.sourceReviewId !== undefined;
    const sourceItems = input.blocks.flatMap((block) =>
      block.sourceItemId ? [block.sourceItemId] : [],
    );
    if (
      linked !== (input.sourceRevision !== undefined) ||
      (linked
        ? !sourceItems.length ||
          new Set(sourceItems).size !== sourceItems.length ||
          input.blocks.some(
            (block) =>
              (block.durationMinutes === undefined) !==
              Boolean(block.sourceItemId),
          )
        : sourceItems.length > 0)
    ) {
      context.addIssue({
        code: "custom",
        path: ["blocks"],
        message:
          "A linked agenda needs a source revision and a unique source identifier for each flexible block.",
      });
      return z.NEVER;
    }
    const fixedMinutes = input.blocks.reduce(
      (total, block) => total + (block.durationMinutes ?? 0),
      0,
    );
    const flexibleCount = input.blocks.filter(
      (block) => block.durationMinutes === undefined,
    ).length;
    const remainingSeconds = (input.durationMinutes - fixedMinutes) * 60;
    if (
      flexibleCount ? remainingSeconds < flexibleCount : remainingSeconds !== 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["durationMinutes"],
        message: flexibleCount
          ? "Allow at least one second per flexible agenda block after fixed durations."
          : "Fixed agenda block durations must add up to the total duration.",
      });
      return z.NEVER;
    }
    const seconds = flexibleCount
      ? Math.floor(remainingSeconds / flexibleCount)
      : 0;
    const remainder = flexibleCount ? remainingSeconds % flexibleCount : 0;
    let flexibleIndex = 0;
    const blockDurations = input.blocks.map(
      (block) =>
        block.durationMinutes ??
        (seconds + Number(flexibleIndex++ < remainder)) / 60,
    );
    return { ...input, blockDurations };
  });

interface ImportRow {
  session_id: string;
  session_payload: string;
  share_id: string | null;
  payload_hash: string;
  deleted_at: string | null;
  workspace_id: string | null;
}

function agendaImportScope(ownerId: string, workspaceId?: string) {
  return workspaceId
    ? {
        importTable: "workspace_agenda_imports",
        scopeColumn: "workspace_id",
        scopeId: workspaceId,
      }
    : {
        importTable: "agenda_imports",
        scopeColumn: "owner_id",
        scopeId: ownerId,
      };
}

async function findAgendaImport(
  sql: Sql,
  { importTable, scopeColumn, scopeId }: ReturnType<typeof agendaImportScope>,
  requestId: string,
) {
  const [entry] = await sql.all<ImportRow>(
    `SELECT a.session_id,s.payload AS session_payload,a.share_id,a.payload_hash,l.deleted_at,sw.workspace_id FROM ${importTable} a JOIN sessions s ON s.id=a.session_id LEFT JOIN session_lifecycle l ON l.session_id=a.session_id LEFT JOIN session_workspaces sw ON sw.session_id=a.session_id WHERE a.${scopeColumn}=$1 AND a.request_id=$2`,
    [scopeId, requestId],
  );
  return entry;
}

function existingAgendaResponse(entry: ImportRow, shareToken: string | null) {
  const session = JSON.parse(entry.session_payload) as Session;
  return {
    sessionId: entry.session_id,
    shareToken,
    date: session.days[0].date,
  };
}

interface Dependencies {
  db: Database;
  defaultSound: () => Promise<SoundSettings>;
  sharing: Awaited<ReturnType<typeof registerSharing>>;
  saveOrder: SaveOrderedAgenda;
}

const concurrentImport = new Error("The agenda import was already recorded.");

export function installAgendaImport(
  app: Express,
  { db, defaultSound, sharing, saveOrder }: Dependencies,
) {
  app.get(`/api${agendaImportWorkspacesPath}`, async (_request, response) => {
    const { id: userId } = response.locals.user as User;
    const workspaces = await db.all<{ id: string; name: string }>(
      "SELECT w.id,w.name FROM workspaces w JOIN workspace_members wm ON wm.workspace_id=w.id WHERE wm.user_id=$1 AND wm.role IN ('admin','editor') ORDER BY w.name,w.id",
      [userId],
    );
    response.json({
      workspaces,
      supportsLiveOrder: true,
      supportsAgendaLookup: true,
      supportsAgendaDate: true,
    });
  });
  app.get(`/api${agendaImportExistingPath}`, async (request, response) => {
    const { requestId, workspaceId } = existingAgendaInput.parse(request.query);
    const { id: userId } = response.locals.user as User;
    if (workspaceId)
      await workspaceAccess(db, workspaceId, userId, ["admin", "editor"]);
    const entry = await findAgendaImport(
      db,
      agendaImportScope(userId, workspaceId),
      requestId,
    );
    if (!entry || entry.deleted_at)
      return fail(404, "AGENDA_NOT_FOUND", "Agenda not found.");
    if (entry.workspace_id !== (workspaceId ?? null))
      return fail(
        409,
        "AGENDA_WORKSPACE_MISMATCH",
        "This agenda has moved to another workspace.",
      );
    const shareToken = await sharing.activeShareToken(
      entry.session_id,
      entry.share_id,
      userId,
      workspaceId,
    );
    response.json(existingAgendaResponse(entry, shareToken));
  });
  app.put(`/api${agendaOrderPath}`, async (request, response) => {
    const input = agendaOrderInput.parse(request.body);
    const { id: userId } = response.locals.user as User;
    response.json(await updateReviewAgendas(db, saveOrder, userId, input));
  });
  app.post(`/api${agendaImportPath}`, async (request, response) => {
    const defaultStartMode = defaultStartModeInput.parse(
      request.query.defaultStartMode,
    );
    // The date is a creation preference. Exclude it to preserve older import
    // fingerprints and keep retries idempotent when the prospective date changes.
    const {
      requestId,
      workspaceId,
      blockDurations,
      sourceRevision,
      date,
      ...input
    } = agendaInput.parse(request.body);
    const { id: ownerId, locale } = response.locals.user as User;
    if (workspaceId)
      await workspaceAccess(db, workspaceId, ownerId, ["admin", "editor"]);
    const scope = agendaImportScope(ownerId, workspaceId);
    const { importTable, scopeColumn, scopeId } = scope;
    const source =
      input.sourceReviewId && sourceRevision !== undefined
        ? {
            sourceReviewId: input.sourceReviewId,
            revision: sourceRevision,
            itemIds: input.blocks.flatMap((block) =>
              block.sourceItemId ? [block.sourceItemId] : [],
            ),
          }
        : undefined;
    let fingerprintInput = input;
    if (source) {
      const canonicalDemos = input.blocks
        .flatMap((block) =>
          block.sourceItemId ? [{ block, id: block.sourceItemId }] : [],
        )
        .sort((left, right) => (left.id < right.id ? -1 : 1));
      let demoIndex = 0;
      fingerprintInput = {
        ...input,
        blocks: input.blocks.map((block) =>
          block.sourceItemId ? canonicalDemos[demoIndex++].block : block,
        ),
      };
    }
    const fingerprint = hashToken(JSON.stringify(fingerprintInput));
    const checkImport = (entry: ImportRow) => {
      if (entry.payload_hash !== fingerprint)
        return fail(
          409,
          "AGENDA_IMPORT_CONFLICT",
          "This request already created a different agenda.",
        );
      if (workspaceId && workspaceId !== entry.workspace_id)
        return fail(
          409,
          "AGENDA_WORKSPACE_MISMATCH",
          "This agenda has moved to another workspace.",
        );
    };
    const respondWithExisting = async (entry: ImportRow) => {
      checkImport(entry);
      const shareToken = await sharing.activeShareToken(
        entry.session_id,
        entry.share_id,
        ownerId,
        workspaceId,
      );
      if (!shareToken)
        return fail(
          409,
          "AGENDA_SHARE_UNAVAILABLE",
          "The original visitor link is no longer available.",
        );
      if (source)
        await applyAgendaOrder(
          db,
          saveOrder,
          entry.session_id,
          ownerId,
          source,
        );
      response.json(existingAgendaResponse(entry, shareToken));
    };

    const existing = await findAgendaImport(db, scope, requestId);
    if (existing) {
      if (!existing.deleted_at) return respondWithExisting(existing);
      checkImport(existing);
    }

    const session = createSession(ownerId, input.title, locale);
    session.folder = input.folder;
    session.sound = await defaultSound();
    const day = session.days[0];
    if (date) day.date = date;
    day.blocks = input.blocks.map((block, index) =>
      newBlock(locale, {
        title: block.title,
        facilitator: block.facilitator,
        description: block.description ?? "",
        duration: blockDurations[index],
      }),
    );
    try {
      const result = await db.transaction(async (sql) => {
        const candidate = workspaceId
          ? await applyWorkspaceDefaults(sql, session, workspaceId, ownerId)
          : sessionInputSchema.parse(session);
        if (input.startTime) candidate.days[0].startTime = input.startTime;
        await recordSessionFolders(sql, undefined, candidate);
        if (existing) {
          // Trash, restore and removal all serialize on the same session row.
          const locked = await sql.run(
            workspaceId
              ? "UPDATE sessions SET version=version WHERE id=$1"
              : "UPDATE sessions SET version=version WHERE id=$1 AND owner_id=$2",
            workspaceId
              ? [existing.session_id]
              : [existing.session_id, ownerId],
          );
          const current = await findAgendaImport(sql, scope, requestId);
          if (
            !locked ||
            current?.session_id !== existing.session_id ||
            !current.deleted_at
          )
            throw concurrentImport;
          checkImport(current);
        }
        await sql.run(
          "INSERT INTO sessions(id,owner_id,payload,version,updated_at) VALUES($1,$2,$3,$4,$5)",
          [
            candidate.id,
            ownerId,
            storedSession(candidate),
            candidate.version,
            candidate.updatedAt,
          ],
        );
        if (defaultStartMode !== undefined)
          await sql.run(
            "INSERT INTO session_timer_defaults(session_id,start_mode) VALUES($1,$2)",
            [candidate.id, defaultStartMode],
          );
        if (source) {
          const itemBlocks = Object.fromEntries(
            input.blocks.flatMap((block, index) =>
              block.sourceItemId
                ? [[block.sourceItemId, day.blocks[index].id]]
                : [],
            ),
          );
          await sql.run(
            "INSERT INTO agenda_live_orders(session_id,source_review_id,day_id,item_blocks,source_revision) VALUES($1,$2,$3,$4,$5)",
            [
              candidate.id,
              source.sourceReviewId,
              day.id,
              JSON.stringify(itemBlocks),
              source.revision,
            ],
          );
        }
        if (workspaceId)
          await sql.run(
            "INSERT INTO session_workspaces(session_id,workspace_id) VALUES($1,$2)",
            [candidate.id, workspaceId],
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
          `INSERT INTO ${importTable}(${scopeColumn},request_id,session_id,share_id,payload_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT(${scopeColumn},request_id) DO UPDATE SET session_id=excluded.session_id,share_id=excluded.share_id WHERE ${importTable}.session_id=$6 AND ${importTable}.payload_hash=excluded.payload_hash`,
          [
            scopeId,
            requestId,
            session.id,
            link.id,
            fingerprint,
            existing?.session_id ?? null,
          ],
        );
        // Roll back the candidate session and share if a concurrent retry won.
        if (!mapped) throw concurrentImport;
        return { shareToken: link.token, date: candidate.days[0].date };
      });
      response.status(201).json({ sessionId: session.id, ...result });
    } catch (error) {
      if (error !== concurrentImport) throw error;
      const winner = await findAgendaImport(db, scope, requestId);
      if (!winner || winner.deleted_at)
        return fail(409, "AGENDA_IMPORT_CONFLICT", "Retry the agenda import.");
      return respondWithExisting(winner);
    }
  });
}
