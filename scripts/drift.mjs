import { isDeepStrictEqual } from "node:util";
import { benchmark } from "../convex/engine.ts";
import { sweep } from "../src/drift.ts";

export async function scoreDrift(threshold) {
  const { createScorer } = await import("@mastra/core/evals");
  const scorer = createScorer({
    id: "drift",
    description: "Correct synthetic matches per 100 invoices",
  }).generateScore(
    ({ run }) =>
      run.output.filter((pass, i) => pass === run.input[i]).length / 100,
  );
  const cases = benchmark(17);
  const input = cases.map((c) => c.verified);
  const results = [];
  for (const row of sweep()) {
    const item = row[threshold];
    const output = cases.map(
      (c) => Math.max(0, Math.min(100, c.match + item.shift)) >= threshold,
    );
    const { score } = await scorer.run({ input, output });
    if (score !== item.correct / 100) throw Error("Independent scoring failed");
    results.push({ ...item, accuracy: score });
  }
  return results;
}

// Only generated numerical fixtures cross the sandbox boundary.
export function pythonReplay() {
  const rows = benchmark(17).map((r) => [r.match, Number(r.verified)]);
  return `import json
rows=${JSON.stringify(rows)}
results=[]
for shift in range(-10,11):
    for threshold in range(101):
        fp=fn=0
        for score,valid in rows:
            passed=max(0,min(100,score+shift))>=threshold
            fp+=int(passed and not valid)
            fn+=int(not passed and valid)
        results.append([fp,fn])
print(json.dumps(results,separators=(',',':')))`;
}
export function verifyReplay(reply, run) {
  const expected = sweep().flatMap((row) =>
    row.map((r) => [r.falsePass, r.falseHold]),
  );
  if (
    reply.exitCode !== 0 ||
    !isDeepStrictEqual(JSON.parse(reply.result), expected)
  )
    throw Error("Independent replay failed");
  const [fp, fn] = expected[10 * 101 + run.threshold];
  const accuracy = 100 - fp - fn;
  if (accuracy !== run.score) throw Error("Independent replay failed");
  return { accuracy, scenarios: expected.length };
}
