import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { newBlock } from "../shared/domain.js";
import type { Session } from "../shared/model.js";
import { harness } from "./support.js";

const endpoint = "/sessions/from-agenda";
const orderPath = `${endpoint}/order`;
const origin = "https://reviews.example.test";

function review() {
  const demos = ["A", "B", "C", "D"].map((title) => ({
    sourceItemId: randomUUID(),
    title,
  }));
  const opening = { title: "Opening", durationMinutes: 5 };
  const closing = { title: "Closing", durationMinutes: 5 };
  const input = {
    requestId: randomUUID(),
    sourceReviewId: randomUUID(),
    sourceRevision: 1,
    title: "Review",
    durationMinutes: 60,
    blocks: [opening, ...demos, closing],
  };
  return { input, demos, opening, closing };
}

test("a linked import retains its agenda and link across new order revisions", async (t) => {
  const h = await harness(t);
  await h.setup();
  const { input, demos, opening, closing } = review();
  const created = await h.owner.request(endpoint, "POST", input);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { sessionId, shareToken } = created.body;
  const path = `/sessions/${sessionId}`;
  const get = async (): Promise<Session> =>
    (await h.owner.request(path)).body.session;
  const original = await get();
  const expectedOrder = [demos[2], demos[0], demos[3], demos[1]];
  const reordered = {
    sourceReviewId: input.sourceReviewId,
    itemIds: expectedOrder.map((item) => item.sourceItemId),
    revision: 3,
  };
  const stale = {
    ...reordered,
    itemIds: demos.map((item) => item.sourceItemId),
    revision: 2,
  };
  const results = await Promise.all([
    h.owner.request(orderPath, "PUT", reordered),
    h.owner.request(orderPath, "PUT", stale),
  ]);
  assert.deepEqual(
    results.map(({ status }) => status),
    [200, 200],
  );
  assert.deepEqual(results[0].body, { matched: 1, updated: 1, partial: 0 });
  const next = await get();
  const blocks = [opening, ...expectedOrder, closing];
  const originalIds = new Map(
    original.days[0].blocks.map(({ id, title }) => [title, id]),
  );
  assert.deepEqual(
    next.days[0].blocks.map(({ id }) => id),
    blocks.map(({ title }) => originalIds.get(title)),
  );
  assert.deepEqual(next.run, original.run);
  assert.equal(JSON.stringify(next).includes(input.sourceReviewId), false);
  assert.equal(JSON.stringify(next).includes(demos[0].sourceItemId), false);

  const visitor = await h.client().request(`/public/${shareToken}`);
  assert.equal(visitor.status, 200);
  assert.deepEqual(
    visitor.body.session.days[0].blocks.map(
      ({ title }: { title: string }) => title,
    ),
    blocks.map(({ title }) => title),
  );
  assert.equal(
    JSON.stringify(visitor.body).includes(demos[0].sourceItemId),
    false,
  );
  const retry = await h.owner.request(endpoint, "POST", {
    ...input,
    sourceRevision: 3,
    date: "2028-03-07",
    blocks,
  });
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.body, created.body);
  assert.equal(
    (
      await h.owner.request(endpoint, "POST", {
        ...input,
        sourceRevision: 4,
        title: "Changed agenda",
      })
    ).status,
    409,
  );
  const newest = await h.owner.request(endpoint, "POST", {
    ...input,
    sourceRevision: 4,
  });
  assert.equal(newest.status, 200);
  assert.deepEqual(newest.body, created.body);
  assert.deepEqual(
    (await get()).days[0].blocks.map(({ title }) => title),
    input.blocks.map(({ title }) => title),
  );

  const expanded = await h.owner.request(orderPath, "PUT", {
    ...reordered,
    itemIds: [
      ...reordered.itemIds,
      ...Array.from({ length: 2996 }, () => randomUUID()),
    ],
    revision: 5,
  });
  assert.equal(expanded.status, 200, JSON.stringify(expanded.body));
  assert.deepEqual(expanded.body, { matched: 1, updated: 1, partial: 1 });
  assert.deepEqual(
    (await get()).days[0].blocks.map(({ title }) => title),
    blocks.map(({ title }) => title),
  );
});

test("live order preserves timer history, the current block, and locally inserted slots", async (t) => {
  const h = await harness(t);
  await h.setup();
  const { input, demos } = review();
  const created = await h.owner.request(endpoint, "POST", input);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const path = `/sessions/${created.body.sessionId}`;
  const { session }: { session: Session } = (await h.owner.request(path)).body;
  session.days[0].blocks.splice(3, 0, newBlock("fr", { title: "Manual" }));
  session.days[0].blocks[4].description = "Local annotation";
  const saved = await h.owner.request(path, "PUT", {
    version: session.version,
    session,
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const start = await h.owner.request(`${path}/run`, "POST", {
    action: "start",
    blockId: session.days[0].blocks[1].id,
  });
  assert.equal(start.status, 200);
  const advance = await h.owner.request(`${path}/run`, "POST", {
    action: "next",
  });
  assert.equal(advance.status, 200);
  const active = advance.body.session.run;

  const requested = [demos[3], demos[1], demos[2], demos[0]];
  const synced = await h.owner.request(orderPath, "PUT", {
    sourceReviewId: input.sourceReviewId,
    itemIds: requested.map((item) => item.sourceItemId),
    revision: 2,
  });
  assert.equal(synced.status, 200);
  assert.deepEqual(synced.body, { matched: 1, updated: 1, partial: 1 });
  const next: Session = (await h.owner.request(path)).body.session;
  assert.deepEqual(
    next.days[0].blocks.map(({ title }) => title),
    ["Opening", "A", "B", "Manual", "D", "C", "Closing"],
  );
  assert.equal(next.days[0].blocks[5].description, "Local annotation");
  assert.deepEqual(next.run, active);
  const visitor = await h
    .client()
    .request(`/public/${created.body.shareToken}`);
  assert.equal(visitor.body.session.run.blockId, active.blockId);
  assert.deepEqual(
    visitor.body.session.days[0].blocks.map(
      ({ title }: { title: string }) => title,
    ),
    next.days[0].blocks.map(({ title }) => title),
  );
});

test("live order reaches all editable agendas and skips closed, trashed, or read-only sessions", async (t) => {
  const h = await harness(t);
  await h.setup();
  const editor = await h.account("editor@example.test");
  const viewer = await h.account("viewer@example.test");
  const workspace = await h.owner.request("/workspaces", "POST", {
    name: "Team",
  });
  assert.equal(workspace.status, 201);
  const workspaceId = workspace.body.workspace.id;
  for (const [account, role] of [
    [editor, "editor"],
    [viewer, "viewer"],
  ] as const) {
    const added = await h.owner.request(
      `/workspaces/${workspaceId}/members`,
      "POST",
      {
        email: account.user.email,
        role,
      },
    );
    assert.equal(added.status, 201, JSON.stringify(added.body));
  }
  const { input, demos } = review();
  const personal = await h.owner.request(endpoint, "POST", input);
  const editorPersonal = await editor.client.request(endpoint, "POST", input);
  const shared = await h.owner.request(endpoint, "POST", {
    ...input,
    workspaceId,
  });
  assert.deepEqual(
    [personal.status, editorPersonal.status, shared.status],
    [201, 201, 201],
  );
  const command = {
    sourceReviewId: input.sourceReviewId,
    itemIds: [...demos].reverse().map((item) => item.sourceItemId),
    revision: 2,
  };
  const originalOrder = input.blocks.map(({ title }) => title);
  const reversedOrder = ["Opening", "D", "C", "B", "A", "Closing"];
  const read = async (
    sessionId: string,
    client = h.owner,
  ): Promise<Session> => {
    const result = await client.request(`/sessions/${sessionId}`);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.session;
  };
  const titles = (session: Session) =>
    session.days[0].blocks.map(({ title }) => title);

  const withoutAccess = await viewer.client.request(orderPath, "PUT", command);
  assert.equal(withoutAccess.status, 200);
  assert.deepEqual(withoutAccess.body, { matched: 0, updated: 0, partial: 0 });
  assert.deepEqual(titles(await read(shared.body.sessionId)), originalOrder);
  const withAccess = await editor.client.request(orderPath, "PUT", command);
  assert.equal(withAccess.status, 200);
  assert.deepEqual(withAccess.body, { matched: 2, updated: 2, partial: 0 });
  assert.deepEqual(titles(await read(personal.body.sessionId)), originalOrder);
  const teamSession = await read(shared.body.sessionId, editor.client);
  const editorSession = await read(
    editorPersonal.body.sessionId,
    editor.client,
  );
  assert.deepEqual(titles(teamSession), reversedOrder);
  assert.deepEqual(titles(editorSession), reversedOrder);

  const closed = await editor.client.request(
    `/sessions/${teamSession.id}/lifecycle`,
    "POST",
    {
      action: "close",
      version: teamSession.version,
    },
  );
  assert.equal(closed.status, 200, JSON.stringify(closed.body));
  const trashed = await editor.client.request(
    `/sessions/${editorSession.id}/trash`,
    "POST",
    {
      version: editorSession.version,
    },
  );
  assert.equal(trashed.status, 200, JSON.stringify(trashed.body));
  const next = await editor.client.request(orderPath, "PUT", {
    ...command,
    itemIds: demos.map((item) => item.sourceItemId),
    revision: 3,
  });
  assert.equal(next.status, 200);
  assert.deepEqual(next.body, { matched: 0, updated: 0, partial: 0 });
  assert.deepEqual(titles(await read(teamSession.id)), reversedOrder);
});

test("live order negotiates exact credentialed CORS and does not expose another owner's agenda", async (t) => {
  const h = await harness(t, { agendaImportOrigin: origin });
  await h.setup();
  const outsider = await h.account("outside@example.test");
  const { input, demos } = review();
  assert.equal(
    (await h.owner.request(`${endpoint}/workspaces`)).body.supportsLiveOrder,
    true,
  );
  assert.equal((await h.owner.request(endpoint, "POST", input)).status, 201);
  const headers = { Origin: origin, "Sec-Fetch-Site": "same-site" };
  const preflight = await h.client().request(orderPath, "OPTIONS", undefined, {
    ...headers,
    "Access-Control-Request-Method": "PUT",
    "Access-Control-Request-Headers": "content-type",
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "PUT");
  const change = {
    sourceReviewId: input.sourceReviewId,
    itemIds: demos.map((item) => item.sourceItemId),
    revision: 2,
  };
  const forbidden = await h.owner.request(orderPath, "PUT", change, {
    ...headers,
    "Sec-Fetch-Site": "cross-site",
  });
  assert.equal(forbidden.status, 403);
  assert.equal(
    (await h.client().request(orderPath, "PUT", change, headers)).status,
    401,
  );
  assert.deepEqual(
    (await outsider.client.request(orderPath, "PUT", change, headers)).body,
    { matched: 0, updated: 0, partial: 0 },
  );
  assert.equal(
    (
      await h.owner.request(
        orderPath,
        "PUT",
        { ...change, itemIds: [demos[0].sourceItemId, demos[0].sourceItemId] },
        headers,
      )
    ).status,
    400,
  );
});
