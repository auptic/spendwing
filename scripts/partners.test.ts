import { it, expect } from "vitest";
import * as Sentry from "@sentry/react";
import { observe, options } from "../src/monitor";
import { stress } from "../src/stress";
import { simulate } from "../convex/engine";

it("replays labels without trusting provider outcomes", () => {
  const run = simulate(8);
  const cases = [36, 38, 51, 63, 77, 82].map((match) => ({
    match,
    verified: match >= 70,
    pass: false,
  }));
  expect(stress(run, { cases })).toMatchObject({ before: 3, after: 6 });
  expect(() => stress(run, { cases: cases.slice(1) })).toThrow();
  expect(() =>
    stress(run, { cases: cases.map((c) => ({ ...c, match: 101 })) }),
  ).toThrow();
  expect(() =>
    stress(run, { cases: cases.map((c) => ({ ...c, verified: "true" })) }),
  ).toThrow();
});
it("captures action spans, metrics, warnings and errors without raw input", async () => {
  const sent: string[] = [];
  Sentry.init({
    ...options("https://public@example.invalid/1"),
    transport: () => ({
      send: async (envelope) => {
        sent.push(JSON.stringify(envelope));
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  });
  try {
    await observe("cycle", false, async () => true);
    await observe("grant", true, async () => false);
    await expect(
      observe("approve", true, async () => {
        throw Error("private-marker");
      }),
    ).rejects.toThrow("private-marker");
    Sentry.captureException(Error("private-marker"), {
      extra: { request: "private-marker" },
      user: { id: "private-marker" },
    });
    await Sentry.flush(2000);
    const output = sent.join("");
    for (const signal of [
      "spendwing.cycle",
      "spendwing.actions",
      "spendwing.duration",
      "Spendwing action",
      "ActionFailure",
      "ApplicationError",
      "blocked",
      "saved",
      "failed",
    ])
      expect(output).toContain(signal);
    expect(output).not.toContain("private-marker");
  } finally {
    await Sentry.close();
  }
});
it("retains release debug IDs while dropping private URL paths", async () => {
  const id = crypto.randomUUID();
  const clean = await options("https://public@example.invalid/1").beforeSend!(
    {
      type: undefined,
      debug_meta: {
        images: [
          {
            type: "sourcemap",
            debug_id: id,
            code_file: "https://private-marker/assets/app.js",
          },
          {
            type: "sourcemap",
            debug_id: id,
            code_file: "/private-marker?query",
          },
        ],
      },
    },
    {},
  );
  expect(clean?.debug_meta?.images).toEqual([
    { type: "sourcemap", debug_id: id, code_file: "/assets/app.js" },
  ]);
  expect(JSON.stringify(clean)).not.toContain("private-marker");
});
