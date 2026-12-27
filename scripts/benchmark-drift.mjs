import assert from "node:assert/strict";
import { benchmark } from "../convex/engine.ts";
import { sweep } from "../src/drift.ts";
const cases = benchmark(17);
function direct() {
  return Array.from({ length: 21 }, (_, i) =>
    Array.from({ length: 101 }, (_, threshold) => {
      let falsePass = 0,
        falseHold = 0;
      for (const c of cases) {
        const pass = Math.max(0, Math.min(100, c.match + i - 10)) >= threshold;
        if (pass && !c.verified) falsePass++;
        if (!pass && c.verified) falseHold++;
      }
      return {
        shift: i - 10,
        threshold,
        falsePass,
        falseHold,
        correct: 100 - falsePass - falseHold,
      };
    }),
  );
}
assert.deepEqual(sweep(), direct());
for (const f of [direct, sweep]) {
  for (let i = 0; i < 30; i++) f();
  const times = Array.from({ length: 300 }, () => {
    const start = performance.now();
    f();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  console.log(f.name, { medianMs: times[150], p95Ms: times[284] });
}
