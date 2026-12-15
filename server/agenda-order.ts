import { z } from "zod";
import { runnableBlocks, transitionRun } from "../shared/domain.js";
import type { Block, Session } from "../shared/model.js";
import type { Database, Sql } from "./db.js";
import { accessibleSessionRows, mappedSession } from "./workspaces.js";

export const agendaOrderPath = "/sessions/from-agenda/order";
export const sourceUuid = z.uuid().transform((value) => value.toLowerCase());
export const sourceRevision = z.int().nonnegative();

export const agendaOrderInput = z.strictObject({
  sourceReviewId: sourceUuid,
  itemIds: z
    .array(sourceUuid)
    .max(3000)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Source item identifiers must be unique.",
    ),
  revision: sourceRevision,
});

type OrderCommand = z.output<typeof agendaOrderInput>;

export type SaveOrderedAgenda = (
  previous: Session,
  next: Session,
  author: string,
  sql: Sql,
  label?: string,
) => Promise<Session>;

interface StoredOrder {
  day_id: string;
  item_blocks: string;
  source_revision: string | number;
}

function rearrange(
  session: Session,
  dayId: string,
  mapping: Record<string, string>,
  itemIds: string[],
) {
  const day = session.days.find((value) => value.id === dayId);
  if (!day) return { session, changed: false, partial: true };

  const requested = itemIds.flatMap((id) => (mapping[id] ? [mapping[id]] : []));
  const requestedIds = new Set(requested);
  const importedIds = new Set(Object.values(mapping));
  const activeDay =
    session.run.dayId === dayId && session.run.status !== "idle";
  let protectedThrough = -1;
  if (activeDay) {
    const activeSlot = day.blocks.findIndex((block) =>
      runnableBlocks([block]).some((step) => step.id === session.run.blockId),
    );
    protectedThrough = activeSlot < 0 ? day.blocks.length : activeSlot;
  }
  const movable = (block: Block, index: number) =>
    requestedIds.has(block.id) &&
    index > protectedThrough &&
    (!activeDay ||
      !Object.hasOwn(session.run.actualDurations ?? {}, block.id)) &&
    (!block.kind || block.kind === "activity") &&
    !block.lockedStart &&
    !block.section;
  const movableById = new Map(
    day.blocks.filter(movable).map((block) => [block.id, block]),
  );
  const ordered = requested.flatMap((id) => {
    const block = movableById.get(id);
    return block ? [block] : [];
  });
  let index = 0;
  const blocks = day.blocks.map((block) =>
    movableById.has(block.id) ? ordered[index++] : block,
  );
  const after = blocks.filter((block) => importedIds.has(block.id));
  const partial =
    requested.length !== itemIds.length ||
    after.length !== requested.length ||
    after.some((block, position) => block.id !== requested[position]);
  const changed = blocks.some(
    (block, position) => block !== day.blocks[position],
  );
  return {
    session: changed
      ? {
          ...session,
          days: session.days.map((value) =>
            value.id === dayId ? { ...day, blocks } : value,
          ),
        }
      : session,
    changed,
    partial,
  };
}

export async function applyAgendaOrder(
  db: Database,
  save: SaveOrderedAgenda,
  sessionId: string,
  userId: string,
  input: OrderCommand,
) {
  return db.transaction(async (sql) => {
    // The timer, trash, and other agenda writes serialize on this row.
    if (
      !(await sql.run("UPDATE sessions SET version=version WHERE id=$1", [
        sessionId,
      ]))
    )
      return null;
    const [access] = await accessibleSessionRows(sql, userId, sessionId);
    if (
      !access ||
      access.closed_at ||
      !["owner", "editor"].includes(access.role)
    )
      return null;
    const [stored] = await sql.all<StoredOrder>(
      "SELECT day_id,item_blocks,source_revision FROM agenda_live_orders WHERE session_id=$1 AND source_review_id=$2",
      [sessionId, input.sourceReviewId],
    );
    if (!stored) return null;
    const recordedRevision = Number(stored.source_revision);
    if (input.revision < recordedRevision)
      return { changed: false, partial: false };

    const previous = mappedSession(access);
    const current = transitionRun(previous, "sync");
    const ordered = rearrange(
      current,
      stored.day_id,
      JSON.parse(stored.item_blocks),
      input.itemIds,
    );
    if (input.revision === recordedRevision)
      return { changed: false, partial: ordered.partial || ordered.changed };
    if (ordered.session !== previous)
      await save(
        previous,
        ordered.session,
        userId,
        sql,
        ordered.changed ? "Review agenda order" : undefined,
      );
    await sql.run(
      "UPDATE agenda_live_orders SET source_revision=$1 WHERE session_id=$2",
      [input.revision, sessionId],
    );
    return { changed: ordered.changed, partial: ordered.partial };
  });
}

export async function updateReviewAgendas(
  db: Database,
  save: SaveOrderedAgenda,
  userId: string,
  input: OrderCommand,
) {
  const targets = await db.all<{ session_id: string }>(
    `SELECT a.session_id FROM agenda_live_orders a
     JOIN sessions s ON s.id=a.session_id
     LEFT JOIN session_workspaces sw ON sw.session_id=s.id
     LEFT JOIN session_lifecycle l ON l.session_id=s.id
     WHERE a.source_review_id=$1 AND l.closed_at IS NULL AND l.deleted_at IS NULL
       AND (s.owner_id=$2 OR EXISTS(SELECT 1 FROM members m WHERE m.session_id=s.id AND m.user_id=$2 AND m.role='editor')
         OR EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id=sw.workspace_id AND wm.user_id=$2 AND wm.role IN ('admin','editor')))
     ORDER BY a.session_id`,
    [input.sourceReviewId, userId],
  );
  const result = { matched: 0, updated: 0, partial: 0 };
  for (const target of targets) {
    const outcome = await applyAgendaOrder(
      db,
      save,
      target.session_id,
      userId,
      input,
    );
    if (!outcome) continue;
    result.matched++;
    result.updated += Number(outcome.changed);
    result.partial += Number(outcome.partial);
  }
  return result;
}
