import http from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const home = mkdtempSync(tmpdir() + "/swmock-");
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
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};
const server = http.createServer((req, res) => {
  const u = req.url;
  console.log(req.method, u.split("?")[0]);
  if (u.includes("/complete")) c.status = "completed";
  let result = c;
  if (u.includes("approval-policy"))
    result = {
      rules: [
        {
          action: "spend_request_create",
          limits: { per_purchase: { amount: 10000, currency: "usd" } },
        },
      ],
    };
  if (u.includes("payment-details"))
    result = {
      payment_details: [
        {
          id: "bal_1",
          type: "BALANCE",
          name: "Balance",
          is_default: true,
          balance_details: {
            available_balance: { amount: 10000, currency: "usd" },
          },
        },
      ],
    };
  if (u.includes("spend_request")) result = s;
  if (u.includes("catalog"))
    result = {
      data: [
        {
          variants: [
            {
              title: "Test",
              profile_id: "profile_1",
              merchant_name: "Demo",
              merchant_sku: "item",
              availability: { status: "in_stock" },
              price: { currency: "usd", amount: 8900 },
            },
          ],
        },
      ],
    };
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(result));
});
server.listen(0, "127.0.0.1", async () => {
  try {
    for (const cmd of [
      "find headphones 100",
      "prepare profile_1 item 100",
      "authorize rcs_1 policy",
      "finish rcs_1",
    ]) {
      const env = {
        PATH: process.env.PATH,
        HOME: home,
        LINK_AUTH_FILE: home + "/auth",
        LINK_ACCESS_TOKEN: "local-fixture",
        LINK_API_BASE_URL: "http://127.0.0.1:" + server.address().port,
        LINK_NO_REFRESH: "1",
      };
      const { stdout } = await promisify(execFile)(
        process.execPath,
        ["scripts/link.mjs", ...cmd.split(" ")],
        { env },
      );
      console.log(JSON.parse(stdout).phase || JSON.parse(stdout).length);
    }
  } catch (e) {
    console.log(e.stderr);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
