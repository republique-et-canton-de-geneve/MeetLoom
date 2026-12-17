import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { readConfig } from "../server/config.js";
import { hashToken } from "../server/security.js";
import { takeSnapshot } from "../server/snapshot.js";
import { DEFAULT_TIMEZONE, localDate } from "../shared/domain.js";
import type { Session, SessionResponse } from "../shared/model.js";
import { richTextToPlain, serializeRichText } from "../shared/richtext.js";
import { sessionInputSchema } from "../shared/validation.js";
import { harness } from "./support.js";

const endpoint = "/sessions/from-agenda";
const plannedStartEndpoint = `${endpoint}?defaultStartMode=planned`;
const workspacesEndpoint = `${endpoint}/workspaces`;
const hubOrigin = "https://hub.example.test";

function existingEndpoint(requestId: string, workspaceId?: string) {
  const params = new URLSearchParams({ requestId });
  if (workspaceId) params.set("workspaceId", workspaceId);
  return `${endpoint}/existing?${params}`;
}

const agenda = () => ({
  requestId: randomUUID(),
  title: "Review",
  durationMinutes: 60,
  blocks: Array.from({ length: 14 }, (_, index) => ({
    title: `Topic ${index + 1}`,
    ...(index === 0 ? { facilitator: "Camille" } : {}),
  })),
});

test("an imported agenda has ordered and timed blocks and a live visitor link", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = agenda();
  const created = await h.owner.request(endpoint, "POST", input);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { sessionId, shareToken } = created.body;
  const stored = (await h.owner.request(`/sessions/${sessionId}`)).body;
  assert.equal(stored.role, "owner");
  const session: Session = stored.session;
  assert.equal(session.title, input.title);
  assert.equal(stored.defaultStartMode, undefined);
  assert.equal(session.days.length, 1);
  const [day] = session.days;
  assert.equal(day.startTime, "09:00");
  assert.deepEqual(
    day.blocks.map((block) => block.title),
    input.blocks.map((block) => block.title),
  );
  assert.deepEqual(
    day.blocks.map((block) => Math.round(block.duration * 60)),
    [258, 258, ...Array(12).fill(257)],
  );
  assert.equal(day.blocks[0].facilitator, "Camille");
  assert.equal(day.blocks[1].facilitator, "");

  const running = await h.owner.request(`/sessions/${sessionId}/run`, "POST", {
    action: "start",
    dayId: day.id,
  });
  assert.equal(running.status, 200, JSON.stringify(running.body));
  const visitor = await h.client().request(`/public/${shareToken}`);
  assert.equal(visitor.status, 200, JSON.stringify(visitor.body));
  assert.equal(visitor.body.session.run.blockId, day.blocks[0].id);
  assert.equal(visitor.body.session.run.plannedTotal, 3600);
  assert.equal(visitor.body.session.days[0].blocks[0].facilitator, "Camille");
  assert.equal(visitor.body.sharing.initialDayId, day.id);
  assert.equal(visitor.body.sharing.allowComments, false);
});

test("an import can preselect the planned start without starting the timer or changing existing agendas", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = agenda();
  const legacy = await h.owner.request(endpoint, "POST", input);
  assert.equal(legacy.status, 201);
  const replay = await h.owner.request(plannedStartEndpoint, "POST", input);
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body, legacy.body);
  const legacyPath = `/sessions/${legacy.body.sessionId}`;
  const legacySession: SessionResponse = (await h.owner.request(legacyPath))
    .body;
  assert.equal(legacySession.defaultStartMode, undefined);
  const legacyEdit = await h.owner.request(legacyPath, "PUT", {
    version: legacySession.session.version,
    session: { ...legacySession.session, title: "Legacy review" },
  });
  assert.equal(legacyEdit.status, 200, JSON.stringify(legacyEdit.body));
  assert.equal(legacyEdit.body.session.title, "Legacy review");

  const optedIn = { ...agenda(), startTime: "14:37" };
  const created = await h.owner.request(plannedStartEndpoint, "POST", optedIn);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const path = `/sessions/${created.body.sessionId}`;
  const storedDocument = async () => {
    const [row] = await h.db.all<{ payload: string }>(
      "SELECT payload FROM sessions WHERE id=$1",
      [created.body.sessionId],
    );
    const document = JSON.parse(row.payload);
    assert.equal(Object.hasOwn(document, "defaultStartMode"), false);
    return sessionInputSchema.parse(document);
  };
  const stored = await storedDocument();
  const { session, defaultStartMode }: SessionResponse = (
    await h.owner.request(path)
  ).body;
  assert.equal(defaultStartMode, "planned");
  assert.equal(session.run.status, "idle");
  assert.equal(session.days[0].startTime, "14:37");
  const edited = await h.owner.request(path, "PUT", {
    version: stored.version,
    session: { ...stored, title: "Renamed review" },
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal((await storedDocument()).title, "Renamed review");
  const run = await h.owner.request(`${path}/run`, "POST", {
    action: "configure",
    autoAdvance: true,
  });
  assert.equal(run.status, 200, JSON.stringify(run.body));
  assert.equal((await storedDocument()).run.autoAdvance, true);
  assert.equal((await h.owner.request(path)).body.defaultStartMode, "planned");
  const copy = await h.owner.request(`${path}/duplicate`, "POST", {});
  assert.equal(copy.status, 201, JSON.stringify(copy.body));
  assert.equal(
    (await h.owner.request(`/sessions/${copy.body.session.id}`)).body
      .defaultStartMode,
    undefined,
  );
  const snapshot = await takeSnapshot(h.db, {
    version: "test",
    revision: null,
  });
  assert.deepEqual(snapshot.tables.session_timer_defaults.rows, [
    [session.id, "planned"],
  ]);
  const implicitRetry = await h.owner.request(endpoint, "POST", optedIn);
  assert.equal(implicitRetry.status, 200);
  assert.deepEqual(implicitRetry.body, created.body);
  const visitor = await h
    .client()
    .request(`/public/${created.body.shareToken}`);
  assert.equal(visitor.status, 200);
  assert.equal(visitor.body.defaultStartMode, undefined);
  assert.equal(visitor.body.session.defaultStartMode, undefined);
});

test("an imported start time keeps the exact hour and minute on the agenda and its share", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = { ...agenda(), startTime: "14:37" };
  const created = await h.owner.request(endpoint, "POST", input);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { sessionId, shareToken } = created.body;
  const stored = await h.owner.request(`/sessions/${sessionId}`);
  assert.equal(stored.body.session.days[0].startTime, "14:37");
  const visitor = await h.client().request(`/public/${shareToken}`);
  assert.equal(visitor.body.session.days[0].startTime, "14:37");
  const retry = await h.owner.request(endpoint, "POST", input);
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.body, created.body);
  assert.equal(
    (await h.owner.request(endpoint, "POST", { ...input, startTime: "14:38" }))
      .status,
    409,
  );

  for (const startTime of ["00:00", "23:59"]) {
    const valid = await h.owner.request(endpoint, "POST", {
      ...input,
      requestId: randomUUID(),
      startTime,
    });
    assert.equal(valid.status, 201, JSON.stringify(valid.body));
  }
  for (const startTime of [
    "9:05",
    "09:5",
    "24:00",
    "14:60",
    "14h37",
    " 14:37",
    null,
    1437,
  ]) {
    const invalid = await h.owner.request(endpoint, "POST", {
      ...input,
      requestId: randomUUID(),
      startTime,
    });
    assert.equal(invalid.status, 400, JSON.stringify(invalid.body));
    assert.equal(invalid.body.code, "VALIDATION_ERROR");
  }
});

test("an explicit agenda date applies only at creation and preserves older import fingerprints", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = {
    requestId: randomUUID(),
    title: "Review",
    durationMinutes: 60,
    blocks: [{ title: "Demo" }],
  };
  const before = localDate(new Date(), DEFAULT_TIMEZONE);
  const legacy = await h.owner.request(endpoint, "POST", input);
  assert.equal(legacy.status, 201);
  const after = localDate(new Date(), DEFAULT_TIMEZONE);
  assert.ok([before, after].includes(legacy.body.date));
  const [record] = await h.db.all<{ payload_hash: string }>(
    "SELECT payload_hash FROM agenda_imports WHERE request_id=$1",
    [input.requestId],
  );
  const originalFingerprint = hashToken(
    JSON.stringify({
      title: input.title,
      durationMinutes: input.durationMinutes,
      blocks: [{ title: "Demo", facilitator: "" }],
    }),
  );
  assert.equal(record.payload_hash, originalFingerprint);
  const legacyRetry = await h.owner.request(endpoint, "POST", {
    ...input,
    date: "2028-02-29",
  });
  assert.equal(legacyRetry.status, 200);
  assert.deepEqual(legacyRetry.body, legacy.body);

  const requested = { ...input, requestId: randomUUID(), date: "2028-02-29" };
  const created = await h.owner.request(
    plannedStartEndpoint,
    "POST",
    requested,
  );
  assert.equal(created.status, 201);
  assert.equal(created.body.date, requested.date);
  const path = `/sessions/${created.body.sessionId}`;
  const { session }: SessionResponse = (await h.owner.request(path)).body;
  assert.equal(session.days[0].date, requested.date);
  const visitor = await h
    .client()
    .request(`/public/${created.body.shareToken}`);
  assert.equal(visitor.body.session.days[0].date, requested.date);
  const nextDate = "2028-03-07";
  const repeat = await h.owner.request(endpoint, "POST", {
    ...requested,
    date: nextDate,
  });
  assert.equal(repeat.status, 200);
  assert.deepEqual(repeat.body, created.body);
  const [datedRecord] = await h.db.all<{ payload_hash: string }>(
    "SELECT payload_hash FROM agenda_imports WHERE request_id=$1",
    [requested.requestId],
  );
  assert.equal(datedRecord.payload_hash, originalFingerprint);

  const edited = await h.owner.request(path, "PUT", {
    version: session.version,
    session: { ...session, days: [{ ...session.days[0], date: nextDate }] },
  });
  assert.equal(edited.status, 200);
  const lookup = await h.owner.request(existingEndpoint(requested.requestId));
  assert.equal(lookup.status, 200);
  assert.deepEqual(lookup.body, { ...created.body, date: nextDate });
  const editedRetry = await h.owner.request(endpoint, "POST", requested);
  assert.equal(editedRetry.status, 200);
  assert.deepEqual(editedRetry.body, lookup.body);

  const trashed = await h.owner.request(`${path}/trash`, "POST", {
    version: edited.body.session.version,
  });
  assert.equal(trashed.status, 200);
  const replacement = await h.owner.request(endpoint, "POST", {
    ...requested,
    date: "2028-03-14",
  });
  assert.equal(replacement.status, 201);
  assert.notEqual(replacement.body.sessionId, created.body.sessionId);
  assert.equal(replacement.body.date, "2028-03-14");

  for (const date of [
    "2026-02-29",
    "2028-02-30",
    "2028-2-29",
    "2028-02-29T00:00:00Z",
    " 2028-02-29",
    "",
    null,
    20280229,
  ]) {
    const invalid = await h.owner.request(endpoint, "POST", {
      ...input,
      requestId: randomUUID(),
      date,
    });
    assert.equal(invalid.status, 400, JSON.stringify(invalid.body));
  }
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 2);
});

test("fixed opening and closing blocks reserve their time before distributing the demos", async (t) => {
  const h = await harness(t);
  await h.setup();
  for (const timing of [
    {
      total: 60,
      opening: 5,
      closing: 5,
      flexible: [215, 215, 215, 215, ...Array(10).fill(214)],
    },
    {
      total: 120,
      opening: 10,
      closing: 15,
      flexible: [408, 408, ...Array(12).fill(407)],
    },
  ]) {
    const review = agenda();
    const input = {
      ...review,
      durationMinutes: timing.total,
      blocks: [
        { title: "Introduction", durationMinutes: timing.opening },
        ...review.blocks,
        { title: "Conclusion", durationMinutes: timing.closing },
      ],
    };
    const created = await h.owner.request(endpoint, "POST", input);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const { sessionId, shareToken } = created.body;
    const { session }: { session: Session } = (
      await h.owner.request(`/sessions/${sessionId}`)
    ).body;
    const [day] = session.days;
    assert.deepEqual(
      day.blocks.map(({ title }) => title),
      input.blocks.map(({ title }) => title),
    );
    assert.deepEqual(
      day.blocks.map(({ duration }) => Math.round(duration * 60)),
      [timing.opening * 60, ...timing.flexible, timing.closing * 60],
    );
    assert.equal(
      (
        await h.owner.request(`/sessions/${sessionId}/run`, "POST", {
          action: "start",
          dayId: day.id,
        })
      ).status,
      200,
    );
    const visitor = await h.client().request(`/public/${shareToken}`);
    assert.equal(visitor.body.session.run.blockId, day.blocks[0].id);
    assert.equal(visitor.body.session.run.plannedTotal, timing.total * 60);
    const retry = await h.owner.request(endpoint, "POST", input);
    assert.equal(retry.status, 200);
    assert.deepEqual(retry.body, created.body);
  }
});

test("fully fixed agendas match their total and invalid block timings are rejected", async (t) => {
  const h = await harness(t);
  await h.setup();
  const base = { ...agenda(), durationMinutes: 120 };
  const fixed = (durationMinutes: number) => ({
    title: "Fixed",
    durationMinutes,
  });
  const valid = await h.owner.request(endpoint, "POST", {
    ...base,
    blocks: [fixed(15), fixed(105)],
  });
  assert.equal(valid.status, 201, JSON.stringify(valid.body));
  const { session }: { session: Session } = (
    await h.owner.request(`/sessions/${valid.body.sessionId}`)
  ).body;
  assert.deepEqual(
    session.days[0].blocks.map(({ duration }) => duration),
    [15, 105],
  );

  const flexible = { title: "Flexible" };
  for (const blocks of [
    [fixed(0), flexible],
    [fixed(1.5), flexible],
    [fixed(1441), flexible],
    [fixed(119)], // No flexible block to receive the unallocated minute.
    [fixed(121)],
    [fixed(120), flexible],
    [fixed(121), flexible],
    [fixed(119), ...Array.from({ length: 61 }, () => flexible)],
  ]) {
    const invalid = await h.owner.request(endpoint, "POST", {
      ...base,
      requestId: randomUUID(),
      blocks,
    });
    assert.equal(invalid.status, 400, JSON.stringify(invalid.body));
    assert.equal(invalid.body.code, "VALIDATION_ERROR");
  }
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 1);
});

test("imports are idempotent per owner and respect revocation until the agenda is trashed", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = { ...agenda(), folder: "Sprint Review Hub" };
  const requests = await Promise.all(
    Array.from({ length: 3 }, () => h.owner.request(endpoint, "POST", input)),
  );
  assert.deepEqual(
    requests.map(({ status }) => status).sort(),
    [200, 200, 201],
  );
  const result = requests[0].body;
  for (const request of requests) assert.deepEqual(request.body, result);
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 1);
  const lookupPath = existingEndpoint(input.requestId.toUpperCase());
  const existing = await h.owner.request(lookupPath);
  assert.equal(existing.status, 200);
  assert.equal(existing.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(existing.body, result);
  assert.equal((await h.owner.request(existingEndpoint("wrong"))).status, 400);

  const changed = await h.owner.request(endpoint, "POST", {
    ...input,
    title: "Another review",
  });
  assert.equal(changed.status, 409);
  assert.equal(changed.body.code, "AGENDA_IMPORT_CONFLICT");
  const { client: other } = await h.account("other@example.test");
  const missingForOther = await other.request(lookupPath);
  assert.equal(missingForOther.status, 404);
  assert.equal(missingForOther.body.code, "AGENDA_NOT_FOUND");
  assert.equal((await other.request("/sessions")).body.sessions.length, 0);
  const otherImport = await other.request(endpoint, "POST", input);
  assert.equal(otherImport.status, 201);
  assert.notEqual(otherImport.body.sessionId, result.sessionId);
  assert.notEqual(otherImport.body.shareToken, result.shareToken);
  for (const [client, owned] of [
    [h.owner, result],
    [other, otherImport.body],
  ] as const) {
    const list = (await client.request("/sessions")).body.sessions;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, owned.sessionId);
    assert.equal(list[0].role, "owner");
    assert.equal(list[0].folder, input.folder);
    assert.equal(list[0].workspaceId, undefined);
    assert.deepEqual((await client.request("/folders")).body.folders, [
      input.folder,
    ]);
  }

  const sharesPath = `/sessions/${result.sessionId}/shares`;
  const { shares } = (await h.owner.request(sharesPath)).body;
  assert.equal(shares.length, 1);
  const renewed = await h.owner.request(
    `${sharesPath}/${shares[0].id}/renew`,
    "POST",
    {},
  );
  assert.equal(renewed.status, 200);
  const retried = await h.owner.request(endpoint, "POST", input);
  assert.equal(retried.status, 200);
  assert.deepEqual(retried.body, {
    sessionId: result.sessionId,
    shareToken: renewed.body.token,
    date: result.date,
  });
  assert.deepEqual((await h.owner.request(lookupPath)).body, retried.body);
  assert.notEqual(renewed.body.token, result.shareToken);
  assert.equal(
    (await h.owner.request(`${sharesPath}/${shares[0].id}`, "DELETE")).status,
    200,
  );
  const afterRevocation = await h.owner.request(endpoint, "POST", input);
  assert.equal(afterRevocation.status, 409);
  assert.equal(afterRevocation.body.code, "AGENDA_SHARE_UNAVAILABLE");
  const afterRevocationLookup = await h.owner.request(lookupPath);
  assert.equal(afterRevocationLookup.status, 200);
  assert.deepEqual(afterRevocationLookup.body, {
    sessionId: result.sessionId,
    shareToken: null,
    date: result.date,
  });
  assert.equal((await h.owner.request(sharesPath)).body.shares.length, 0);
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 1);

  const path = `/sessions/${result.sessionId}`;
  const { session } = (await h.owner.request(path)).body;
  assert.equal(
    (
      await h.owner.request(`${path}/trash`, "POST", {
        version: session.version,
      })
    ).status,
    200,
  );
  const trashed = await h.owner.request(lookupPath);
  assert.equal(trashed.status, 404);
  assert.equal(trashed.body.code, "AGENDA_NOT_FOUND");
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 0);
  const replacement = await h.owner.request(endpoint, "POST", input);
  assert.equal(replacement.status, 201);
  assert.notEqual(replacement.body.sessionId, result.sessionId);
  const otherReplay = await other.request(endpoint, "POST", input);
  assert.equal(otherReplay.status, 200);
  assert.deepEqual(otherReplay.body, otherImport.body);
});

test("an older trashed import can be recreated once without removing the original from the trash", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = agenda();
  const first = await h.owner.request(endpoint, "POST", input);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const original = first.body;
  const [key] = await h.db.all<{ payload_hash: string }>(
    "SELECT payload_hash FROM agenda_imports WHERE request_id=$1",
    [input.requestId],
  );
  assert.equal(
    key.payload_hash,
    hashToken(
      JSON.stringify({
        title: input.title,
        durationMinutes: input.durationMinutes,
        blocks: input.blocks.map(({ title, facilitator }) => ({
          title,
          facilitator: facilitator ?? "",
        })),
      }),
    ),
    "existing imports without the new optional fields retain their fingerprint",
  );
  const originalPath = `/sessions/${original.sessionId}`;
  const { session } = (await h.owner.request(originalPath)).body;
  assert.equal(
    (
      await h.owner.request(`${originalPath}/trash`, "POST", {
        version: session.version,
      })
    ).status,
    200,
  );
  assert.equal((await h.owner.request(originalPath)).status, 404);
  assert.equal(
    (await h.client().request(`/public/${original.shareToken}`)).status,
    404,
  );
  const changed = await h.owner.request(endpoint, "POST", {
    ...input,
    title: "Different agenda",
  });
  assert.equal(changed.status, 409);
  assert.equal(changed.body.code, "AGENDA_IMPORT_CONFLICT");

  const attempts = await Promise.all(
    Array.from({ length: 3 }, () => h.owner.request(endpoint, "POST", input)),
  );
  assert.deepEqual(
    attempts.map(({ status }) => status).sort(),
    [200, 200, 201],
  );
  const replacement = attempts[0].body;
  for (const attempt of attempts) assert.deepEqual(attempt.body, replacement);
  assert.notEqual(replacement.sessionId, original.sessionId);
  assert.notEqual(replacement.shareToken, original.shareToken);
  assert.equal(
    (await h.client().request(`/public/${replacement.shareToken}`)).status,
    200,
  );
  assert.deepEqual(
    (await h.owner.request("/sessions")).body.sessions.map(
      ({ id }: { id: string }) => id,
    ),
    [replacement.sessionId],
  );

  const trash = (await h.owner.request("/trash/sessions")).body.sessions;
  assert.deepEqual(
    trash.map(({ id }: { id: string }) => id),
    [original.sessionId],
  );
  assert.equal(
    (
      await h.owner.request(
        `/trash/sessions/${original.sessionId}/restore`,
        "POST",
        {
          version: trash[0].version,
        },
      )
    ).status,
    200,
  );
  assert.equal((await h.owner.request(originalPath)).status, 200);
  assert.equal(
    (await h.client().request(`/public/${original.shareToken}`)).status,
    200,
  );
  const afterRestore = await h.owner.request(endpoint, "POST", input);
  assert.equal(afterRestore.status, 200);
  assert.deepEqual(afterRestore.body, replacement);
});

test("imports register a personal folder and preserve audience descriptions as plain text", async (t) => {
  const h = await harness(t);
  await h.setup();
  const example = agenda();
  const description = "Public cible : Équipe A & B\nRôles : <lecteurs>";
  const input = {
    ...example,
    folder: " / Sprint Review Hub / ",
    blocks: [{ ...example.blocks[0], description }, ...example.blocks.slice(1)],
  };
  const created = await h.owner.request(endpoint, "POST", input);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { sessionId, shareToken } = created.body;
  const { session } = (await h.owner.request(`/sessions/${sessionId}`)).body;
  assert.equal(session.folder, "Sprint Review Hub");
  assert.equal(session.workspaceId, undefined);
  const listing = await h.owner.request("/folders");
  assert.deepEqual(listing.body.folders, ["Sprint Review Hub"]);
  const visitor = await h.client().request(`/public/${shareToken}`);
  assert.equal(visitor.status, 200);
  const publicBlocks = visitor.body.session.days[0].blocks;
  assert.equal(richTextToPlain(publicBlocks[0].description), description);
  assert.equal(publicBlocks[1].description, "");

  const invalid = await h.owner.request(endpoint, "POST", {
    ...input,
    requestId: randomUUID(),
    folder: "Sprint Review Hub/../escape",
  });
  assert.equal(invalid.status, 400);
  const richDescription = serializeRichText({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Markup" }] },
    ],
  });
  const wrongFormat = await h.owner.request(endpoint, "POST", {
    ...input,
    requestId: randomUUID(),
    blocks: [{ ...input.blocks[0], description: richDescription }],
  });
  assert.equal(wrongFormat.status, 400);
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 1);
});

test("invalid agenda imports leave no sessions and require authentication", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = agenda();
  assert.equal((await h.client().request(endpoint, "POST", input)).status, 401);
  const wrongOrigin = await h.owner.request(endpoint, "POST", input, {
    Origin: "https://different.example.test",
  });
  assert.equal(wrongOrigin.status, 403);
  for (const invalid of [
    { ...input, blocks: [] },
    { ...input, durationMinutes: 1.5 },
    {
      ...input,
      blocks: Array.from({ length: 61 }, () => input.blocks[0]),
      durationMinutes: 1,
    },
  ]) {
    const rejected = await h.owner.request(endpoint, "POST", invalid);
    assert.equal(rejected.status, 400, JSON.stringify(rejected.body));
  }
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 0);
});

test("workspace imports share one agenda with editors and enforce workspace visibility and defaults", async (t) => {
  const h = await harness(t, { agendaImportOrigin: hubOrigin });
  await h.setup();
  const editor = await h.account("editor@example.test");
  const viewer = await h.account("viewer@example.test");
  const outsider = await h.account("outside@example.test");
  const created = await h.owner.request("/workspaces", "POST", {
    name: "Team",
  });
  assert.equal(created.status, 201);
  const workspace = created.body.workspace;
  for (const [member, role] of [
    [editor, "editor"],
    [viewer, "viewer"],
  ] as const)
    assert.equal(
      (
        await h.owner.request(`/workspaces/${workspace.id}/members`, "POST", {
          email: member.user.email,
          role,
        })
      ).status,
      201,
    );
  const settings = await h.owner.request(`/workspaces/${workspace.id}`, "PUT", {
    name: workspace.name,
    version: workspace.version,
    settings: { defaults: { startTime: "10:30" } },
  });
  assert.equal(settings.status, 200);

  const headers = { Origin: hubOrigin, "Sec-Fetch-Site": "same-site" };
  const list = await editor.client.request(
    workspacesEndpoint,
    "GET",
    undefined,
    headers,
  );
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.workspaces, [{ id: workspace.id, name: "Team" }]);
  assert.equal(list.body.supportsAgendaLookup, true);
  assert.equal(list.body.supportsAgendaDate, true);
  assert.equal(list.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  assert.equal(list.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.deepEqual(
    (await h.owner.request(workspacesEndpoint)).body.workspaces,
    list.body.workspaces,
  );
  for (const { client } of [viewer, outsider])
    assert.deepEqual(
      (await client.request(workspacesEndpoint)).body.workspaces,
      [],
    );
  const anonymous = await h
    .client()
    .request(workspacesEndpoint, "GET", undefined, headers);
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  const denied = await editor.client.request(
    workspacesEndpoint,
    "GET",
    undefined,
    {
      ...headers,
      Origin: "https://other.example.test",
    },
  );
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
  const unrelated = await editor.client.request(
    "/workspaces",
    "GET",
    undefined,
    headers,
  );
  assert.equal(unrelated.headers.get("Access-Control-Allow-Origin"), null);

  const input = {
    ...agenda(),
    workspaceId: workspace.id,
    folder: "Sprint Review Hub",
  };
  const lookupPath = existingEndpoint(input.requestId, workspace.id);
  const preflight = await h.client().request(lookupPath, "OPTIONS", undefined, {
    ...headers,
    "Access-Control-Request-Method": "GET",
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "GET");
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  assert.equal(
    (await editor.client.request(lookupPath, "GET", undefined, headers)).status,
    404,
  );
  const imported = await h.owner.request(plannedStartEndpoint, "POST", input);
  assert.equal(imported.status, 201, JSON.stringify(imported.body));
  const path = `/sessions/${imported.body.sessionId}`;
  const organizer = (await h.owner.request(path)).body;
  const existing = await editor.client.request(
    lookupPath,
    "GET",
    undefined,
    headers,
  );
  assert.equal(existing.status, 200);
  assert.deepEqual(existing.body, imported.body);
  assert.equal(existing.headers.get("Cache-Control"), "no-store");
  assert.equal(existing.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  assert.equal(
    existing.headers.get("Access-Control-Allow-Credentials"),
    "true",
  );
  assert.equal((await h.client().request(lookupPath)).status, 401);
  assert.equal((await viewer.client.request(lookupPath)).status, 403);
  const unavailable = await outsider.client.request(lookupPath);
  assert.equal(unavailable.status, 404);
  assert.equal(unavailable.body.code, "NOT_FOUND");
  assert.equal(
    (
      await editor.client.request(lookupPath, "GET", undefined, {
        ...headers,
        Origin: "https://other.example.test",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await editor.client.request(lookupPath, "GET", undefined, {
        ...headers,
        "Sec-Fetch-Site": "cross-site",
      })
    ).status,
    403,
  );
  assert.equal(organizer.role, "owner");
  assert.equal(organizer.session.workspaceId, workspace.id);
  assert.equal(organizer.session.days[0].startTime, "10:30");
  assert.equal(organizer.defaultStartMode, "planned");
  assert.equal(organizer.session.folder, input.folder);
  assert.deepEqual(
    (await editor.client.request(`/folders?workspaceId=${workspace.id}`)).body
      .folders,
    [input.folder],
  );
  assert.deepEqual((await h.owner.request("/folders")).body.folders, []);
  assert.equal((await viewer.client.request(path)).body.role, "viewer");
  assert.equal((await outsider.client.request(path)).status, 404);
  assert.equal(
    (await viewer.client.request(endpoint, "POST", input)).status,
    403,
  );
  assert.equal(
    (await outsider.client.request(endpoint, "POST", input)).status,
    404,
  );
  assert.equal((await editor.client.request(`${path}/shares`)).status, 403);
  const repeated = await editor.client.request(endpoint, "POST", input);
  assert.equal(repeated.status, 200);
  assert.deepEqual(repeated.body, imported.body);

  const personal = await h.owner.request(endpoint, "POST", {
    ...input,
    workspaceId: undefined,
  });
  assert.equal(personal.status, 201);
  assert.notEqual(personal.body.sessionId, imported.body.sessionId);
  assert.equal(
    (await editor.client.request(`/sessions/${personal.body.sessionId}`))
      .status,
    404,
  );

  const scheduled = await editor.client.request(endpoint, "POST", {
    ...input,
    requestId: randomUUID(),
    startTime: "15:45",
    date: "2028-02-29",
  });
  assert.equal(scheduled.status, 201, JSON.stringify(scheduled.body));
  const workspaceAgenda = await h.owner.request(
    `/sessions/${scheduled.body.sessionId}`,
  );
  assert.equal(workspaceAgenda.body.session.workspaceId, workspace.id);
  assert.equal(workspaceAgenda.body.session.days[0].startTime, "15:45");
  assert.equal(workspaceAgenda.body.session.days[0].date, "2028-02-29");
  assert.equal(scheduled.body.date, "2028-02-29");
  const unchanged = await editor.client.request(`/workspaces/${workspace.id}`);
  assert.equal(unchanged.body.workspace.settings.defaults.startTime, "10:30");

  assert.equal(
    (
      await h.owner.request(`${path}/trash`, "POST", {
        version: organizer.session.version,
      })
    ).status,
    200,
  );
  const replacement = await editor.client.request(
    plannedStartEndpoint,
    "POST",
    input,
  );
  assert.equal(replacement.status, 201);
  assert.notEqual(replacement.body.sessionId, imported.body.sessionId);
  assert.notEqual(replacement.body.shareToken, imported.body.shareToken);
  const replacementPath = `/sessions/${replacement.body.sessionId}`;
  const shared = (await editor.client.request(replacementPath)).body;
  assert.equal(shared.role, "owner");
  assert.equal(shared.session.workspaceId, workspace.id);
  assert.equal(shared.defaultStartMode, "planned");
  assert.equal((await h.owner.request(replacementPath)).body.role, "editor");
  assert.equal(
    (
      await editor.client.request(`${replacementPath}/workspace`, "PUT", {
        workspaceId: null,
        version: shared.session.version,
      })
    ).status,
    200,
  );
  const moved = await h.owner.request(endpoint, "POST", input);
  assert.equal(moved.status, 409);
  assert.equal(moved.body.code, "AGENDA_WORKSPACE_MISMATCH");
  const movedLookup = await h.owner.request(lookupPath);
  assert.equal(movedLookup.status, 409);
  assert.equal(movedLookup.body.code, "AGENDA_WORKSPACE_MISMATCH");
  assert.equal(movedLookup.body.sessionId, undefined);
  assert.equal(movedLookup.body.shareToken, undefined);
});

test("the configured Hub origin can only preflight and post a JSON agenda with its MeetLoom session", async (t) => {
  const h = await harness(t, { agendaImportOrigin: hubOrigin });
  await h.setup();
  const headers = { Origin: hubOrigin, "Sec-Fetch-Site": "same-site" };
  const preflight = await h.client().request(endpoint, "OPTIONS", undefined, {
    ...headers,
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "content-type",
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  assert.equal(
    preflight.headers.get("Access-Control-Allow-Credentials"),
    "true",
  );
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "POST");
  assert.equal(
    preflight.headers.get("Access-Control-Allow-Headers")?.toLowerCase(),
    "content-type",
  );
  assert.match(preflight.headers.get("Vary") ?? "", /\bOrigin\b/i);

  for (const override of [
    { Origin: "https://other.example.test" },
    { "Access-Control-Request-Method": "PUT" },
    { "Access-Control-Request-Headers": "content-type, authorization" },
    { "Sec-Fetch-Site": "cross-site" },
  ]) {
    const denied = await h.client().request(endpoint, "OPTIONS", undefined, {
      ...headers,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
      ...override,
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
  }

  const input = agenda();
  const anonymous = await h.client().request(endpoint, "POST", input, headers);
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  for (const [path, method, override] of [
    ["/sessions", "POST", {}],
    [endpoint, "PUT", {}],
    [endpoint, "POST", { Origin: "https://other.example.test" }],
    [endpoint, "POST", { "Sec-Fetch-Site": "cross-site" }],
  ] as const) {
    const denied = await h.owner.request(path, method, input, {
      ...headers,
      ...override,
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal((await h.owner.request("/sessions")).body.sessions.length, 0);

  const allowed = await h.owner.request(endpoint, "POST", input, headers);
  assert.equal(allowed.status, 201);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), hubOrigin);
  assert.equal(allowed.headers.get("Access-Control-Allow-Credentials"), "true");
});

test("AGENDA_IMPORT_ORIGIN accepts one bare canonical HTTPS origin", () => {
  assert.equal(readConfig({}).app.agendaImportOrigin, undefined);
  assert.equal(
    readConfig({ AGENDA_IMPORT_ORIGIN: hubOrigin }).app.agendaImportOrigin,
    hubOrigin,
  );
  for (const origin of [
    "*",
    "http://hub.example.test",
    "https://hub.example.test/",
    "https://hub.example.test/reviews",
    "https://hub.example.test?redirect=https://other.example.test",
    "https://user@hub.example.test",
    "https://hub.example.test,https://other.example.test",
  ]) {
    assert.throws(
      () => readConfig({ AGENDA_IMPORT_ORIGIN: origin }),
      /AGENDA_IMPORT_ORIGIN/,
    );
  }
});
