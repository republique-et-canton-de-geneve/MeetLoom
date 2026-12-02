import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { readConfig } from "../server/config.js";
import type { Session } from "../shared/model.js";
import { harness } from "./support.js";

const endpoint = "/sessions/from-agenda";
const hubOrigin = "https://hub.example.test";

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
