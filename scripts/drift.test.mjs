import { test, expect } from "vitest";
import { benchmark, simulate } from "../convex/engine.ts";
import { sweep } from "../src/drift.ts";
import { scoreDrift, verifyReplay } from "./drift.mjs";

test("all drift cells agree with direct classification, including clipped scores", () => {
  const grid = sweep();
  const cases = benchmark(17);
  expect(grid).toHaveLength(21);
  grid.forEach((row, i) => {
    expect(row).toHaveLength(101);
    row.forEach((cell, threshold) => {
      const pass = (c) =>
        Math.min(100, Math.max(0, c.match + i - 10)) >= threshold;
      const falsePass = cases.filter((c) => pass(c) && !c.verified).length;
      const falseHold = cases.filter((c) => !pass(c) && c.verified).length;
      expect(cell).toEqual({
        threshold,
        shift: i - 10,
        falsePass,
        falseHold,
        correct: 100 - falsePass - falseHold,
      });
    });
  });
});
test("Mastra agrees at every shift and zero shift matches the ledger", async () => {
  const run = simulate(8);
  const rows = await scoreDrift(run.threshold);
  expect(rows).toHaveLength(21);
  expect(rows[10].correct).toBe(run.score);
}, 15000);
test("replay rejects a single changed error count, incomplete output and failed execution", () => {
  const pairs = sweep()
    .flat()
    .map((c) => [c.falsePass, c.falseHold]);
  const check = (exitCode = 0) =>
    verifyReplay({ exitCode, result: JSON.stringify(pairs) }, simulate(8));
  expect(check().scenarios).toBe(2121);
  expect(() => check(1)).toThrow();
  pairs[100][0]++;
  expect(() => check()).toThrow();
  pairs.pop();
  expect(() => check()).toThrow();
});
