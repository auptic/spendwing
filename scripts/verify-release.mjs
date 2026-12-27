// One opt-in synthetic failure from the compiled bundle. Block all external browser traffic.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 4281, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  const origin = "http://127.0.0.1:4281";
  const dsn = new URL(process.env.VITE_SENTRY_DSN);
  const request = page.waitForRequest(
    (req) =>
      req.method() === "POST" &&
      new URL(req.url()).origin === dsn.origin &&
      req.postData()?.includes('"type":"ActionFailure"'),
    { timeout: 15000 },
  );
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.fulfill({
          status: 200,
          body: "{}",
          headers: { "Access-Control-Allow-Origin": "*" },
        }),
  );
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "orbit-state") throw Error("test-marker");
      return write.call(this, key, value);
    };
  });
  await page.goto(origin + "/lab");
  await page.getByRole("button", { name: "Run cycle" }).click();
  const req = await request;
  const body = req.postData();
  const [header, item, event] = body
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
  assert.equal(item.type, "event");
  assert.equal(event.tags.operation, "cycle");
  assert.equal(event.tags.storage, "local");
  assert.equal(event.release, process.env.VITE_SENTRY_RELEASE);
  assert.ok(!body.includes("test-marker") && !event.request && !event.user);
  assert.ok(
    event.debug_meta?.images?.some((i) =>
      event.exception.values[0].stacktrace.frames.some(
        (f) => f.filename === i.code_file,
      ),
    ),
  );
  if (process.env.SEND_PROBE === "yes") {
    assert.equal(
      new URL(req.url()).pathname,
      "/api" + dsn.pathname + "/envelope/",
    );
    event.environment = "release-verification";
    event.fingerprint = ["spendwing-release-check", event.release];
    const response = await fetch(req.url(), {
      method: "POST",
      redirect: "error",
      body:
        [header, { type: "event" }, event]
          .map((o) => JSON.stringify(o))
          .join("\n") + "\n",
    });
    assert.equal(response.status, 200);
    console.log("Accepted synthetic event", event.event_id);
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
