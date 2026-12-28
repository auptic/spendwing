// Run with Node 24 and the path to Wrangler's dry-run film-worker.js.
// All outbound requests terminate in this test process.
import assert from "node:assert/strict";
import { Miniflare, Response, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";
const origin = "https://spendwing.joshwilliams-research.workers.dev";
const calls = [];
const mf = new Miniflare(
  convertV4MiniflareOptions({
    cf: false,
    workers: [
      {
        name: "spendwing",
        modules: true,
        script: readFileSync(process.argv[2], "utf8"),
        compatibilityDate: "2026-12-27",
        compatibilityFlags: ["nodejs_compat"],
        durableObjects: {
          WALLETS: { className: "WalletSession", useSQLite: true },
        },
        bindings: {
          LINK_ENABLED: "true",
          LINK_CLIENT_ID: "test-client",
          LINK_CLIENT_SECRET: "test-secret",
          LINK_PUBLISHABLE_KEY: "pk_live_fixture",
        },
        outboundService: async (request) => {
          const form = new URLSearchParams(await request.text());
          assert.equal(
            request.headers.get("Authorization"),
            "Bearer pk_live_fixture",
          );
          assert.equal(form.get("client_secret"), "test-secret");
          calls.push(request.url);
          if (request.url === "https://login.link.com/auth/revoke") {
            assert.equal(form.get("token"), "test-refresh");
            return new Response(null, { status: 200 });
          }
          assert.equal(request.url, "https://login.link.com/auth/token");
          assert.equal(form.get("code"), "sample");
          return Response.json({
            access_token: "test-access",
            refresh_token: "test-refresh",
            expires_in: 3600,
            scope: "payment_methods.agentic",
            token_type: "Bearer",
          });
        },
      },
    ],
  }),
);
try {
  const post = (op, cookie = "") =>
    mf.dispatchFetch(
      origin + "/oauth/link/" + (op === "connect" ? "connect" : "wallet"),
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Cookie: cookie,
        },
        body: JSON.stringify({ op }),
      },
    );
  const start = await post("connect");
  assert.equal(start.status, 303);
  const auth = new URL(start.headers.get("location"));
  const cookie = start.headers.get("set-cookie").split(";")[0];
  const other = (await post("connect")).headers.get("set-cookie").split(";")[0];
  const callback = (c) =>
    mf.dispatchFetch(
      auth.searchParams.get("redirect_uri") +
        "?code=sample&state=" +
        auth.searchParams.get("state"),
      { headers: { Cookie: c }, redirect: "manual" },
    );
  assert.match((await callback(other)).headers.get("location"), /failed$/);
  assert.equal(
    (await callback(cookie)).headers.get("location"),
    origin + "/#purchase",
  );
  assert.match((await callback(cookie)).headers.get("location"), /failed$/);
  const status = async (c) => (await post("status", c)).json();
  assert.equal((await status(other)).connected, false);
  const wallet = await status(cookie);
  assert.equal(wallet.connected, true);
  assert.equal(wallet.checkoutEnabled, false);
  assert.equal((await post("prepare", cookie)).status, 403);
  assert.equal(
    (await (await post("disconnect", cookie)).json()).revocationPending,
    false,
  );
  assert.equal((await status(cookie)).connected, false);
  assert.deepEqual(calls, [
    "https://login.link.com/auth/token",
    "https://login.link.com/auth/revoke",
  ]);
  console.log(
    "PASS: Worker + two isolated SQLite Durable Objects + simulated Link authorization and revocation",
  );
} finally {
  await mf.dispose();
}
