// No network access, credentials, or real sellers.
export function practiceClient(db, decision) {
  const total = (amount) => [{ type: "total", amount }];
  const get = () => db.get("sample");
  async function update(c, shipping) {
    const group = c.fulfillment.methods[0].groups[0];
    group.selected_option_id = shipping;
    c.totals = total(
      c.line_items[0].item.price + 500 + (shipping === "fast" ? 1500 : 0),
    );
    await db.put("sample", c);
    return c;
  }
  return {
    approvalPolicy: {
      retrieve: async () => ({
        rules: [
          {
            action: "spend_request_create",
            limits: { per_purchase: { amount: 10000, currency: "usd" } },
            allowed_payment_methods: ["BALANCE"],
          },
        ],
      }),
    },
    paymentMethods: {
      list: async () => [
        {
          id: "sample_balance",
          type: "BALANCE",
          balance_details: {
            available_balance: { amount: 10000, currency: "usd" },
          },
        },
      ],
    },
    ucp: {
      async searchCatalog({ query }) {
        return {
          data: [
            {
              variants: [7900, 9500].map((amount, i) => ({
                profile_id: "sample_" + i,
                merchant_sku: query + i,
                merchant_name: ["Local Audio", "Express Audio"][i],
                title: "Noise-canceling " + query,
                price: { currency: "USD", amount },
                availability: { status: "in_stock" },
              })),
            },
          ],
        };
      },
      async createCheckout({ business, line_items }) {
        const id = line_items[0].id;
        return update(
          {
            id: "demo_" + crypto.randomUUID(),
            currency: "USD",
            status: "ready_for_complete",
            line_items: [
              {
                quantity: 1,
                item: {
                  id,
                  price: business === "sample_0" ? 7900 : 9500,
                  title: "Noise-canceling " + id.slice(0, -1),
                },
              },
            ],
            fulfillment: {
              methods: [
                {
                  type: "shipping",
                  id: "shipping",
                  selected_destination_id: "sample",
                  groups: [
                    {
                      id: "group",
                      options: [
                        { id: "standard", title: "Friday", totals: total(0) },
                        { id: "fast", title: "Today", totals: total(1500) },
                      ],
                    },
                  ],
                },
              ],
            },
          },
          "standard",
        );
      },
      retrieveCheckout: get,
      async updateCheckout(id, p) {
        return update(
          await get(),
          p.fulfillment.methods[0].groups[0].selected_option_id,
        );
      },
      async completeCheckout() {
        const c = await get();
        c.status = "completed";
        await db.put("sample", c);
      },
    },
    spendRequests: {
      async create(p) {
        const s = {
          ...p,
          id: crypto.randomUUID(),
          status: p.use_approval_policy
            ? p.payment_details === "sample_balance" && p.amount <= 10000
              ? "approved"
              : "denied"
            : "pending_approval",
        };
        await db.put("request", s);
        return s;
      },
      async retrieve() {
        const stored = await db.get("request");
        if (stored.use_approval_policy) return stored;
        return {
          ...stored,
          status: decision === "approve" ? "approved" : "denied",
        };
      },
    },
  };
}
