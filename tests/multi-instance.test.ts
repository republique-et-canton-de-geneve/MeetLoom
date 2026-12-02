import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Pool } from "pg";
import { createApp } from "../server/app.js";
import { PresenceStore } from "../server/presence.js";
import { listen, stop } from "./support.js";

const postgresUrl = process.env.TEST_DATABASE_URL;
const origin = "https://meetloom.example.test";

test(
  "application pods start together, share presence and serialize agenda recreation on PostgreSQL",
  { skip: postgresUrl ? false : "PostgreSQL only (TEST_DATABASE_URL)" },
  async (t) => {
    const schema = `meetloom_multi_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: postgresUrl, max: 1 });
    await admin.query(`CREATE SCHEMA "${schema}"`);
    t.after(async () => {
      try {
        await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await admin.end();
      }
    });
    const url = new URL(postgresUrl!);
    url.searchParams.set("options", `-c search_path=${schema}`);
    // Without the startup lock, concurrent CREATE TABLE IF NOT EXISTS
    // statements race on PostgreSQL's catalog and one pod fails to start.
    const pods = await Promise.all(
      [1, 2, 3].map(() =>
        createApp({
          databaseUrl: url.href,
          origin,
          rateLimits: false,
        }),
      ),
    );
    t.after(() => Promise.all(pods.map((pod) => pod.close())));
    const [first, second] = pods.map((pod) => new PresenceStore(pod.db));
    await first.touch({
      sessionId: "one",
      userId: "owner",
      clientId: "tab",
      blockId: null,
      editing: false,
    });
    const seen = await second.list("one", [
      { userId: "owner", name: "Owner", role: "owner" },
    ]);
    assert.equal(seen.participants.length, 1);

    const servers = pods.slice(0, 2).map((pod) => createServer(pod.app));
    const bases = await Promise.all(servers.map(listen));
    t.after(() => Promise.all(servers.map(stop)));
    let cookie = "";
    const request = (
      index: number,
      path: string,
      method = "GET",
      data?: object,
    ) =>
      fetch(`${bases[index]}/api${path}`, {
        method,
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
    const setup = await request(0, "/auth/setup", "POST", {
      name: "Owner",
      email: "owner@example.test",
      password: "temporary-pod-fixture-123",
      locale: "en",
    });
    assert.equal(setup.status, 201);
    cookie = setup.headers.get("set-cookie")!.split(";")[0];
    const workspaceResponse = await request(0, "/workspaces", "POST", {
      name: "Team",
    });
    assert.equal(workspaceResponse.status, 201);
    const { workspace } = await workspaceResponse.json();
    const agenda = {
      requestId: randomUUID(),
      title: "Presentation",
      durationMinutes: 60,
      folder: "Sprint Review Hub",
      workspaceId: workspace.id,
      blocks: [{ title: "Demo" }],
    };
    const endpoint = "/sessions/from-agenda";
    const original = await request(0, endpoint, "POST", agenda);
    assert.equal(original.status, 201);
    const { sessionId: originalId } = await original.json();
    const stored = await request(1, `/sessions/${originalId}`);
    assert.equal(stored.status, 200);
    const { session } = await stored.json();
    const trashed = await request(1, `/sessions/${originalId}/trash`, "POST", {
      version: session.version,
    });
    assert.equal(trashed.status, 200);

    const retries = await Promise.all(
      bases.map((_, index) => request(index, endpoint, "POST", agenda)),
    );
    assert.deepEqual(retries.map(({ status }) => status).sort(), [200, 201]);
    const [replacement, retry] = await Promise.all(
      retries.map((response) => response.json()),
    );
    assert.deepEqual(replacement, retry);
    assert.notEqual(replacement.sessionId, originalId);
    const trash = await request(0, "/trash/sessions");
    const { sessions } = await trash.json();
    assert.deepEqual(
      sessions.map(({ id }: { id: string }) => id),
      [originalId],
    );
  },
);
