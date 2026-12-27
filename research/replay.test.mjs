// Run npm test -- research/replay.test.mjs with Node 24. No network or account access.
import { test } from "vitest";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { strict as assert } from "node:assert";
import { empty, apply, evaluate } from "../src/wallet.ts";
const command = fileURLToPath(
  new URL(
    "../.agents/skills/spendwing-checkout/scripts/checkout.mjs",
    import.meta.url,
  ),
);
function request() {
  const { url, sku } = JSON.parse(
    execFileSync(process.execPath, [command, "search"]),
  );
  return { id: url.split("/").at(-1), sku, approved: true };
}
test("wallet request identity and outcome evidence", () => {
  const w = apply(empty, { cards: [0], places: [0] });
  const a = request(),
    b = request();
  const one = apply(w, a),
    repeated = apply(one, a),
    separate = apply(one, b);
  const balance = (w) => evaluate(w, "search", "").remaining;
  assert.equal(balance(one), 9200);
  assert.equal(balance(repeated), 9200);
  assert.equal(balance(separate), 8400);
  const budget = apply(w, { grant: { sku: "search", left: 1600 } });
  const batch = apply(budget, { sku: "search", tasks: [a.id, b.id] });
  assert.equal(balance(batch), 8400);
  assert.equal(batch.grant.left, 0);
  assert.equal(apply(batch, { sku: "search", tasks: [request().id] }), batch);
  console.table(
    [
      ["First approval", one],
      ["Same link approved twice", repeated],
      ["Two fresh links both approved", separate],
      ["Two budgeted tasks", batch],
    ].map(([scenario, w]) => ({
      scenario,
      receipts: w.history.length,
      simulatedUSD: (10000 - balance(w)) / 100,
    })),
  );
  console.log(
    "Stored receipt fields:",
    Object.keys(batch.history[0]).join(", "),
  );
});
