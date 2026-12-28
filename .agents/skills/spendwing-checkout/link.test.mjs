import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run, dollars, options } from "./scripts/link-order.mjs";
function mock() {
  const dir = mkdtempSync(join(tmpdir(), "sw-order-"));
  const c = {
    id: "rcs_1",
    status: "ready_for_complete",
    currency: "USD",
    line_items: [
      { quantity: 1, item: { id: "item", title: "Headphones", price: 8900 } },
    ],
    totals: [{ type: "total", amount: 9899 }],
    fulfillment: {
      methods: [
        {
          id: "ship",
          type: "shipping",
          selected_destination_id: "dest",
          groups: [
            { id: "g", options: [{ id: "slow" }], selected_option_id: "slow" },
          ],
        },
      ],
    },
  };
  const s = {
    id: "lsrq_1",
    amount: 9899,
    network_id: "profile_1",
    credential_type: "shared_payment_token",
    currency: "usd",
    status: "approved",
    secret: "NEVER_RETURN",
  };
  const rule = { amount: 9900, currency: "usd" };
  const log = [];
  const call = async (...a) => {
    log.push(a);
    if (a[0] === "approval-policy")
      return {
        rules: [
          { action: "spend_request_create", limits: { per_purchase: rule } },
        ],
      };
    if (a[0] === "payment-methods")
      return [
        {
          id: "bal_1",
          type: "BALANCE",
          balance_details: {
            available_balance: { amount: 10000, currency: "USD" },
          },
        },
      ];
    if (a[0] === "spend-request") return s;
    if (a[2] === "complete") {
      if (c.fail) throw Error("timeout");
      c.status = "completed";
    }
    return c;
  };
  return { log, c, s, rule, go: (...args) => run(args, call, dir) };
}
async function ready() {
  const x = mock();
  await x.go("prepare", "profile_1", "item", "100");
  return x;
}
test("validates cents without rounding excess decimals", () => {
  assert.equal(dollars("59.99"), 5999);
  for (const s of ["-1", "1e4", "1.999", "0"]) assert.throws(() => dollars(s));
  assert.equal(options({ data: [] }, 100).length, 0);
});
test("approval policy uses balance and exact checkout total only once", async () => {
  const { log, go } = await ready();
  const r = await go("authorize", "rcs_1", "policy");
  assert.ok(!JSON.stringify(r).includes("NEVER_RETURN"));
  const req = log.find((a) => a[0] === "spend-request");
  for (const field of [
    "--use-approval-policy",
    "--no-request-approval",
    "9899",
    "bal_1",
    "profile_1",
  ])
    assert.ok(req.includes(field));
  assert.equal((await go("finish", "rcs_1")).phase, "completed");
  await assert.rejects(go("finish", "rcs_1"));
  assert.equal(log.filter((a) => a[2] === "complete").length, 1);
});
test("reject over-budget tax, wrong currency, quantity, substitutions and missing shipping", async () => {
  for (const change of [
    (c) => (c.totals[0].amount = 10001),
    (c) => (c.currency = "CAD"),
    (c) => (c.line_items[0].quantity = 2),
    (c) => (c.line_items[0].item.id = "other"),
    (c) => (c.fulfillment.methods = []),
  ]) {
    const { c, go, log } = await ready();
    change(c);
    await assert.rejects(go("authorize", "rcs_1", "manual"));
    assert.ok(!log.some((a) => a[0] === "spend-request"));
  }
});
test("low policy does not silently fall back", async () => {
  const { rule, go, log } = await ready();
  rule.amount = 200;
  await assert.rejects(go("authorize", "rcs_1", "policy"));
  assert.ok(!log.some((a) => a[0] === "spend-request"));
});
test("denied and pending are not submitted, changed destination stops payment", async () => {
  const { s, c, go, log } = await ready();
  s.status = "pending_approval";
  await go("authorize", "rcs_1", "manual");
  await go("finish", "rcs_1");
  s.status = "denied";
  await go("finish", "rcs_1");
  s.status = "approved";
  c.fulfillment.methods[0].selected_destination_id = "different";
  await assert.rejects(go("finish", "rcs_1"));
  assert.ok(!log.some((a) => a[2] === "complete"));
});
test("ambiguous submission stays locked", async () => {
  const { c, go, log } = await ready();
  await go("authorize", "rcs_1", "manual");
  c.fail = true;
  await assert.rejects(go("finish", "rcs_1"));
  await assert.rejects(go("finish", "rcs_1"));
  assert.equal(log.filter((a) => a[2] === "complete").length, 1);
});

test("setup check isolates auth and catalog and never creates a checkout", async () => {
  const calls = [];
  const auth = { authenticated: false, pending: true, access_token: "hidden" };
  const call = async (...args) => {
    calls.push(args);
    if (args[0] === "auth") return auth;
    return { data: [] };
  };
  const check = () => run(["check"], call);
  assert.equal((await check()).catalog, "unchecked");
  assert.deepEqual(calls, [["auth", "status"]]);
  auth.authenticated = true;
  assert.deepEqual(await check(), {
    authenticated: true,
    catalog: "available",
  });
  assert.deepEqual(calls.at(-1), [
    "ucp",
    "catalog",
    "search",
    "--query",
    "headphones",
    "--limit",
    "1",
  ]);
  const failed = await run(["check"], async (cmd) => {
    if (cmd === "auth") return auth;
    throw Error("hidden");
  });
  assert.equal(failed.catalog, "unconfirmed");
  assert.ok(!JSON.stringify(failed).includes("hidden"));
});

test("changing shipping terms under the same option ID stops payment", async () => {
  const { go, c } = await ready();
  await go("authorize", "rcs_1", "manual");
  c.fulfillment.methods[0].groups[0].options[0].title = "Delayed";
  await assert.rejects(go("finish", "rcs_1"), /changed/);
});

test("buy binds shipping and total and submits exactly once under policy", async () => {
  const { go, log } = await ready();
  const buy = (...args) => go("buy", "rcs_1", "policy", ...args);
  await assert.rejects(buy("98.99", "fast"));
  await assert.rejects(buy("98.98", "slow"));
  assert.ok(!log.some((a) => a[0] === "spend-request"));
  const receipt = await buy("98.99", "slow");
  assert.equal(receipt.phase, "completed");
  assert.equal(receipt.merchantStatus, "completed");
  await assert.rejects(buy("98.99", "slow"));
  assert.equal(log.filter((a) => a[2] === "complete").length, 1);
});
test("buy never submits a pending or refused policy request", async () => {
  for (const status of ["pending_approval", "denied"]) {
    const { go, log, s } = await ready();
    s.status = status;
    const result = await go("buy", "rcs_1", "policy", "98.99", "slow");
    assert.equal(result.linkStatus, status);
    assert.ok(!log.some((a) => a[2] === "complete"));
  }
});
