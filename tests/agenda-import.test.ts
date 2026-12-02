import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Session } from "../shared/model.js";
import { harness } from "./support.js";

const endpoint = "/sessions/from-agenda";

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
  assert.equal(session.days.length, 1);
  const [day] = session.days;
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

test("concurrent retries reuse the same owner session and respect a revoked link", async (t) => {
  const h = await harness(t);
  await h.setup();
  const input = agenda();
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

  const changed = await h.owner.request(endpoint, "POST", {
    ...input,
    title: "Another review",
  });
  assert.equal(changed.status, 409);
  assert.equal(changed.body.code, "AGENDA_IMPORT_CONFLICT");
  const { client: other } = await h.account("other@example.test");
  const otherImport = await other.request(endpoint, "POST", input);
  assert.equal(otherImport.status, 201);
  assert.notEqual(otherImport.body.sessionId, result.sessionId);
  assert.notEqual(otherImport.body.shareToken, result.shareToken);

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
  });
  assert.notEqual(renewed.body.token, result.shareToken);
  assert.equal(
    (await h.owner.request(`${sharesPath}/${shares[0].id}`, "DELETE")).status,
    200,
  );
  const afterRevocation = await h.owner.request(endpoint, "POST", input);
  assert.equal(afterRevocation.status, 409);
  assert.equal(afterRevocation.body.code, "AGENDA_SHARE_UNAVAILABLE");
  assert.equal((await h.owner.request(sharesPath)).body.shares.length, 0);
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
