// Local operator only. No HTTP listener, no public client credentials in the app.
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { searchShop } from "../shop-catalog.mjs";

const cli = fileURLToPath(
  new URL(
    "../.shop-agent.local/node_modules/@shopify/shop/bin/shop.mjs",
    import.meta.url,
  ),
);
const auth = join(homedir(), ".config", "spendwing-personal", "shop.json");
function invoke(args, input) {
  const proc = spawnSync(process.execPath, [cli, ...args], {
    input,
    encoding: "utf8",
    timeout: 30000,
    maxBuffer: 6000000,
    env: { PATH: process.env.PATH, HOME: homedir(), SHOP_AUTH_FILE: auth },
  });
  let result;
  try {
    result = JSON.parse(proc.stdout);
  } catch {
    throw Error(
      "No CLI response. Check the local Shop install and Node version.",
    );
  }
  if (!result.ok)
    throw Error(
      "Shop did not confirm this request (" +
        String(result.error?.code ?? "unknown").replace(/[^a-z_]/gi, "") +
        ").",
    );
  return result.data;
}

const [action = "status", query, budget] = process.argv.slice(2);
try {
  if (action === "status") {
    const account = invoke(["account"]);
    const permissions = account.spend_permissions;
    console.log(
      JSON.stringify(
        {
          connected: true,
          deliveryAddressOnFile: Array.isArray(account.addresses)
            ? account.addresses.length > 0
            : null,
          savedPaymentMethod: Array.isArray(account.selectable_instruments)
            ? account.selectable_instruments.length > 0
            : null,
          activePermissions: Array.isArray(permissions)
            ? permissions.filter((p) => p.status === "active").length
            : null,
          checkoutEligibility: "unconfirmed",
        },
        null,
        2,
      ),
    );
  } else if (action === "search") {
    if (!/^\d{1,5}(\.\d{1,2})?$/.test(budget))
      throw Error("Provide a USD price limit.");
    const offers = await searchShop(
      query,
      Math.round(Number(budget) * 100),
      (name, args) => {
        if (name !== "search_catalog") throw Error("Only search is allowed.");
        // Bound the WASM CLI response size on macOS pipes.
        args.catalog.pagination.limit = 2;
        return invoke(["search", "--arguments", "-"], JSON.stringify(args));
      },
    );
    console.log(
      JSON.stringify(
        offers.map(({ merchant, name, options, cents, product }) => ({
          merchant,
          name,
          options,
          cents,
          product,
        })),
        null,
        2,
      ),
    );
  } else if (action === "dry-run") {
    for (const [operation, args] of [
      ["create_checkout", ["checkout", "create", "--variant", "1002"]],
      [
        "complete_checkout",
        [
          "checkout",
          "complete",
          "sample",
          "--instrument",
          JSON.stringify({
            id: "fictional",
            handler_id: "shop_pay",
            type: "shop_pay",
            credential: { type: "shop_token" },
          }),
        ],
      ],
    ]) {
      const preview = invoke([
        ...args,
        "--shop",
        "example-store.com",
        "--reviewer",
        "human",
        "--dry-run",
      ]);
      if (
        !preview.dry_run ||
        preview.requests?.[0]?.body?.params?.name !== operation
      )
        throw Error("Unexpected preview.");
      console.log(operation + " preview verified. No request sent.");
    }
  } else throw Error("Use status, dry-run or search QUERY MAX_USD.");
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
