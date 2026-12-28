import { expect, test } from "vitest";
import { stagePayment, approvePayment } from "../shop-pay.mjs";

function fixture() {
  const offer = {
    category: "catalog",
    host: "demo.myshopify.com",
    merchant: "Demo",
    cents: 900,
    id: "45",
  };
  const c = {
    id: "cart",
    currency: "USD",
    status: "ready_for_complete",
    continue_url: "https://demo.myshopify.com/checkouts/test",
    line_items: [
      {
        quantity: 1,
        item: { id: "gid://shopify/ProductVariant/45", price: 900 },
      },
    ],
    totals: [{ type: "total", amount: 1000 }],
    messages: [
      {
        code: "checkout_summary",
        type: "warning",
        content_type: "markdown",
        content: "**Pay $10.00?**",
      },
    ],
    payment: {
      instruments: ["1111", "2222"].map((id) => ({
        id,
        type: "shop_pay",
        handler_id: "shop_pay",
        display: { description: "Visa " + id },
        credential: { token: "private" },
      })),
    },
  };
  const storage = new Map();
  storage.put = (key, value) => storage.set(key, structuredClone(value));
  let queue = Promise.resolve();
  storage.transaction = (fn) => (queue = queue.then(() => fn(storage)));
  return { c, storage, stage: () => stagePayment(storage, c, offer, 1100) };
}
test("never stages escalated, unsupported or over-budget purchases", async () => {
  const { c, storage, stage } = fixture();
  c.status = "requires_escalation";
  expect(await stage()).toEqual({ status: "merchant", url: c.continue_url });
  c.status = "ready_for_complete";
  c.payment.instruments = [];
  expect((await stage()).status).toBe("merchant");
  c.totals[0].amount = 1101;
  expect((await stage()).status).toBe("over_budget");
  expect(storage.size).toBe(0);
});
test("requires explicit method and unchanged terms", async () => {
  const { c, storage, stage } = fixture();
  const view = await stage();
  expect(JSON.stringify([view, ...storage.values()])).not.toContain("private");
  await expect(approvePayment(storage, async () => c, view)).rejects.toThrow(
    "Approval",
  );
  c.totals = [{ type: "total", amount: 1001 }];
  await expect(
    approvePayment(storage, async () => c, { ...view, method: 0 }),
  ).rejects.toThrow("changed");
});
test.each([true, false])(
  "racing approvals submit once and reconcile after timeout (%s)",
  async (confirmed) => {
    const { c, storage, stage } = fixture();
    const input = { ...(await stage()), method: 1 };
    const attempts = [];
    const call = async (name, args) => {
      if (name === "complete_checkout") {
        attempts.push(args);
        throw Error("timeout");
      }
      return attempts.length
        ? {
            id: c.id,
            status: "completed",
            order: confirmed ? { id: "order" } : null,
          }
        : c;
    };
    const results = await Promise.allSettled([
      approvePayment(storage, call, input),
      approvePayment(storage, call, input),
    ]);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].checkout.payment.instruments).toEqual([
      { ...c.payment.instruments[1], selected: true },
    ]);
    expect(
      results
        .filter((r) => r.status === "fulfilled")
        .map((r) => r.value.status),
    ).toEqual([confirmed ? "completed" : "unconfirmed"]);
  },
);
