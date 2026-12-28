// Run after npm run build. All browser and provider traffic stays in fixtures.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ShopSession } from "../shop-session.mjs";
import { normalize } from "../shop-catalog.mjs";
const browser = await chromium.launch({ channel: "chrome" });
const original = globalThis.fetch;
try {
  for (const width of [390, 1412]) {
    for (const enabled of [false, true]) {
      const page = await browser.newPage({ viewport: { width, height: 870 } });
      const db = new Map([
        ["auth", { access: "fixture", expires: Date.now() + 60000 }],
      ]);
      db.transaction = (fn) => fn(db);
      db.put = (key, value) => db.set(key, structuredClone(value));
      const session = new ShopSession(
        { storage: db },
        { SHOP_DELEGATED: "enabled" },
      );
      const variant = {
        id: "gid://shopify/ProductVariant/45",
        title: "Travel backpack",
        seller: {
          name: "Sample",
          id: "gid://shopify/Shop/1",
          domain: "sample.myshopify.com",
          url: "https://sample.example",
        },
        url: "https://sample.example/products/bag?variant=45",
        options: [],
        price: { currency: "USD", amount: 2500 },
        availability: { available: true },
      };
      const catalog = { products: [{ variants: [variant] }] };
      const replies = {
        get_account: {
          spend_permissions: [
            {
              id: "rule",
              status: "active",
              currency: "USD",
              approval_limit: 10000,
            },
          ],
        },
        lookup_catalog: catalog,
        create_checkout: {
          id: "checkout",
          status: "ready_for_complete",
          currency: "USD",
          line_items: [{ quantity: 1, item: { id: variant.id, price: 2500 } }],
          totals: [{ type: "total", amount: 2700 }],
          continue_url: "https://sample.myshopify.com/cart/c/test",
          payment: {
            instruments: [
              { id: "card", type: "shop_pay", handler_id: "shop_pay" },
            ],
          },
        },
        complete_checkout: {
          id: "checkout",
          status: "completed",
          order: { id: "sample-receipt" },
        },
      };
      let submits = 0;
      globalThis.fetch = async (url, init) => {
        assert.equal(url, "https://mcp.shop.com/");
        const { name } = JSON.parse(init.body).params;
        if (name === "complete_checkout") submits++;
        return Response.json({ result: { structuredContent: replies[name] } });
      };
      await page.route("**/*", async (r) => {
        const req = r.request(),
          url = new URL(req.url()),
          path = url.pathname;
        if (url.host !== "localhost") return r.abort();
        if (path === "/api/ask")
          return r.fulfill({
            json: {
              text: "Found one",
              offers: normalize(catalog, 10000),
              filters: { budget: 100 },
            },
          });
        if (path.startsWith("/oauth/shop/")) {
          if (!enabled) return r.fulfill({ json: { enabled: false } });
          const response = await session.fetch(
            new Request(url, {
              method: req.method(),
              body: req.postData() ?? undefined,
            }),
          );
          return r.fulfill({
            status: response.status,
            json: await response.json(),
          });
        }
        if (path !== "/" && !path.startsWith("/assets/")) return r.abort();
        return r.fulfill({
          path: "dist" + (path === "/" ? "/index.html" : path),
        });
      });
      page.setDefaultTimeout(4000);
      await page.goto("http://localhost/");
      await page
        .locator(".actions a")
        .filter({ hasText: "Buy for me" })
        .click();
      await page
        .getByRole("heading", { name: "Buy for me", exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();
      if (!enabled)
        await page.getByText(/Live agent purchases are unavailable/).waitFor();
      else await page.getByText("Set up agent spending").waitFor();
      assert.ok(
        await page
          .locator("dialog.ask")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      await page.getByText("Find a travel backpack under $100").click();
      await page.locator(".result-card").click();
      assert.equal(submits, 0);
      const buy = page.getByRole("button", { name: /Buy for me · up to/ });
      if (enabled) {
        await buy.click();
        await page.getByText("Order sample-receipt").waitFor();
        assert.equal(submits, 1);
      } else {
        await page.getByText("Prepare Shopify checkout").waitFor();
        assert.equal(await buy.count(), 0);
      }
      console.log(
        width,
        enabled ? "confirmed practice fixture" : "guest only",
        submits,
      );
      await page.close();
    }
  }
} finally {
  globalThis.fetch = original;
  await browser.close();
}
