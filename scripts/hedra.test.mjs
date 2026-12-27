import { it, expect, vi, afterEach } from "vitest";
import { challenge, estimate, audio, narrate } from "./hedra.mjs";
import { simulate } from "../convex/engine.ts";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function setup(...responses) {
  vi.stubEnv("HEDRA_API_KEY", "test");
  vi.stubEnv("HEDRA_VOICE_ID", "catalog");
  const fetch = vi.fn(async () => Response.json(responses.shift()));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
it("sends only summary and validates model cases", async () => {
  const cases = [20, 35, 47, 50, 73, 82].map((match) => ({
    match,
    verified: match >= 70,
  }));
  const fetch = setup({
    choices: [{ message: { content: JSON.stringify({ cases }) } }],
  });
  const report = await challenge(simulate(8));
  expect(report.cases).toEqual(cases);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toMatch(/chat\/completions$/);
  expect(options.headers.Authorization).toBe("Bearer test");
  expect(options.body).not.toMatch(/Orbit Labs|vendor|budget|spent/);
});
it("estimates without submitting", async () => {
  const fetch = setup({ cost: 1 });
  await estimate(simulate(3));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toMatch(/elevenlabs-v3\/estimate$/);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Key test");
});
it("never resubmits failed jobs or downloads expired outputs", async () => {
  const fetch = setup(
    { job_id: "test-id" },
    { status: "FAILED" },
    { status: "COMPLETED" },
    { outputs: [{ status: "EXPIRED", url: "https://example.invalid" }] },
  );
  await expect(narrate(simulate(2))).rejects.toThrow(/failed/);
  await expect(audio("test-id")).rejects.toThrow(/expired/);
  await expect(audio("../bad")).rejects.toThrow(/Invalid/);
  expect(fetch.mock.calls.map((c) => c[1].method)).toEqual([
    "POST",
    "GET",
    "GET",
    "GET",
  ]);
});
it("downloads a completed output without forwarding credentials", async () => {
  const fetch = setup(
    { status: "COMPLETED" },
    { outputs: [{ status: "COMPLETED", url: "https://example.invalid/clip" }] },
  );
  const mock = fetch.getMockImplementation();
  fetch.mockImplementation(async (url, ...args) =>
    url.endsWith("/clip") ? new Response("ID3test") : mock(url, ...args),
  );
  const { unlinkSync, readFileSync } = await import("node:fs");
  const name = await audio("test-" + crypto.randomUUID());
  try {
    expect(readFileSync(name, "utf8")).toBe("ID3test");
    expect(fetch.mock.calls.at(-1)[1].headers).toBeUndefined();
  } finally {
    unlinkSync(name);
  }
});

import { evaluate, compare } from "./evaluation.mjs";
it("compares fixed cases without leaking answer keys or hiding malformed responses", async () => {
  const fetch = setup(
    {
      choices: [
        {
          message: {
            content: JSON.stringify({
              labels: [true, true, false, false, true, false],
            }),
          },
        },
      ],
      usage: { total_tokens: 85 },
    },
    { choices: [{ message: { content: "bad" } }] },
  );
  const reports = [await evaluate("kimi-k3"), await evaluate("glm-5.3")];
  expect(fetch.mock.calls[0][1].body).not.toMatch(/"valid"|"score"/);
  expect(compare(reports, 73)).toMatchObject([
    { falsePass: 1, falseHold: 1, correct: 4, tokens: 85 },
    { malformed: true, usable: 0 },
  ]);
  await expect(evaluate("other")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
});
