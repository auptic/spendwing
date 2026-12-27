import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { standard } from "../convex/engine";
const service = api.narrations;
const input = { count: 8, policy: standard };
const setup = async () => {
  vi.useFakeTimers();

  vi.stubEnv("HEDRA_API_KEY", "mock");
  vi.stubEnv("HEDRA_VOICE_ID", "catalog");
  vi.stubEnv("HEDRA_DAILY_USD", "0.03");
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  const ids = await t.run(async (ctx) => [
    await ctx.db.insert("users", {}),
    await ctx.db.insert("users", {}),
  ]);
  vi.stubEnv("HEDRA_REVIEWERS", ids.join(","));
  const a = t.withIdentity({ tokenIdentifier: ids[0] });
  const b = t.withIdentity({ tokenIdentifier: ids[1] });
  const fetch = vi.fn(async (url: string) =>
    Response.json(
      url.endsWith("/estimate")
        ? { cost: 0.022, currency: "USD" }
        : url.includes("/jobs/")
          ? {
              status: "COMPLETED",
              cost: 0.021,
              currency: "USD",
              outputs: [
                { status: "COMPLETED", url: "https://example.invalid/private" },
              ],
            }
          : { job_id: "job_123" },
    ),
  );
  vi.stubGlobal("fetch", fetch);
  return { t, a, b, fetch };
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("no anonymous generation, invalid runs, disabled spending or tampered prices", async () => {
  const { t, a, fetch } = await setup();
  await expect(t.action(service.quote, input)).rejects.toThrow();
  await expect(
    a.action(service.quote, { ...input, count: 0 }),
  ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  const quote = await a.action(service.quote, input);
  await expect(
    a.action(service.confirm, { ...input, ...quote, amount: 0.001 }),
  ).rejects.toThrow();
  vi.stubEnv("HEDRA_DAILY_USD", "0");
  await expect(
    a.action(service.confirm, { ...input, ...quote }),
  ).rejects.toThrow();
});
test("concurrent confirmations queue one job, reconcile cost, enforce ownership and expire playback", async () => {
  const { t, a, b, fetch } = await setup();
  const args = { ...input, ...(await a.action(service.quote, input)) };
  const [id, other] = await Promise.all([
    a.action(service.confirm, args),
    a.action(service.confirm, args),
  ]);
  expect(id).toEqual(other);
  await vi.advanceTimersByTimeAsync(1);
  await t.finishInProgressScheduledFunctions();
  expect(
    fetch.mock.calls.filter(([u]) => u.endsWith("elevenlabs-v3")),
  ).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(4000);
  await t.finishInProgressScheduledFunctions();
  expect((await a.query(service.current, input))?.job).toMatchObject({
    state: "ready",
    actual: 0.021,
  });
  expect((await b.query(service.current, input))?.job).toBeNull();
  await expect(b.action(service.playback, { id })).rejects.toThrow();
  expect(await a.action(service.playback, { id })).toMatch(/private/);
  const second = { ...input, count: 9 };
  await expect(
    a.action(service.confirm, {
      ...second,
      ...(await a.action(service.quote, second)),
    }),
  ).rejects.toThrow(/Limit/);
  await vi.advanceTimersByTimeAsync(3601000);
  await t.finishInProgressScheduledFunctions();
  await expect(a.action(service.playback, { id })).rejects.toThrow();
});
test("lost submission response never triggers another billable request", async () => {
  const { a, t, fetch } = await setup();
  const args = { ...input, ...(await a.action(service.quote, input)) };
  const id = await a.action(service.confirm, args);
  fetch.mockRejectedValueOnce(Error("lost"));
  await vi.advanceTimersByTimeAsync(10);
  await t.finishInProgressScheduledFunctions();
  expect((await a.query(service.current, input))?.job?.state).toBe("uncertain");
  await t.action(internal.narrations.submit, { id });
  expect(fetch).toHaveBeenCalledTimes(3);
});
test("webhook rejects missing signatures", async () => {
  const { t } = await setup();
  expect(
    (await t.fetch("/hedra/webhook", { method: "POST", body: "{}" })).status,
  ).toBe(403);
});
test("signed callback is verified, replay-safe and only wakes an authenticated result lookup", async () => {
  const { t, a, fetch } = await setup();
  const pair = await crypto.subtle.generateKey("Ed25519", true, [
    "sign",
    "verify",
  ]);
  vi.stubEnv(
    "HEDRA_WEBHOOK_PUBLIC_KEY",
    btoa(
      String.fromCharCode(
        ...new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
      ),
    ),
  );
  await a.action(service.confirm, {
    ...input,
    ...(await a.action(service.quote, input)),
  });
  await vi.advanceTimersByTimeAsync(1);
  await t.finishInProgressScheduledFunctions();
  const body = JSON.stringify({ job_id: "job_123", status: "COMPLETED" });
  const bytes = new TextEncoder();
  const hex = (data: ArrayBuffer) =>
    Array.from(new Uint8Array(data), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  const time = String(Math.floor(Date.now() / 1000));
  const digest = hex(await crypto.subtle.digest("SHA-256", bytes.encode(body)));
  const message = [time, "job_123", "job.completed", "false", digest].join(
    "\n",
  );
  const signature = hex(
    await crypto.subtle.sign("Ed25519", pair.privateKey, bytes.encode(message)),
  );
  const headers = {
    "X-Hedra-Webhook-Id": "job_123",
    "X-Hedra-Webhook-Timestamp": time,
    "X-Hedra-Webhook-Event": "job.completed",
    "X-Hedra-Webhook-Redelivery": "false",
    "X-Hedra-Webhook-Signature": signature,
  };
  const send = (text: string) =>
    t.fetch("/hedra/webhook", { method: "POST", headers, body: text });
  expect((await send(body + " ")).status).toBe(403);
  expect((await send(body)).status).toBe(204);
  expect((await send(body)).status).toBe(204);
  await vi.advanceTimersByTimeAsync(4000);
  await t.finishInProgressScheduledFunctions();
  expect(
    fetch.mock.calls.filter(([url]) => url.includes("/jobs/")),
  ).toHaveLength(1);
  expect((await a.query(service.current, input))?.job?.state).toBe("ready");
});
test("polling retries rate limits and recognizes expired media", async () => {
  const { t, a, fetch } = await setup();
  await a.action(service.confirm, {
    ...input,
    ...(await a.action(service.quote, input)),
  });
  await vi.advanceTimersByTimeAsync(1);
  await t.finishInProgressScheduledFunctions();
  fetch
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(
      Response.json({ status: "COMPLETED", outputs: [{ status: "EXPIRED" }] }),
    );
  for (const duration of [3100, 4000]) {
    await vi.advanceTimersByTimeAsync(duration);
    await t.finishInProgressScheduledFunctions();
  }
  expect((await a.query(service.current, input))?.job?.state).toBe("expired");
});

// Only unit fixtures use synthetic principals. See sessions.test.ts for component checks.
vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: {
    auth: {
      getUserIdentity: () => Promise<{ tokenIdentifier: string } | null>;
    };
  }) => (await ctx.auth.getUserIdentity())?.tokenIdentifier ?? null,
}));
