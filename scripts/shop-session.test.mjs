import { test, expect, vi, afterEach } from "vitest";
import { shopSession, ShopSession } from "../shop-session.mjs";
import { normalize } from "../shop-catalog.mjs";
const site = "https://spendwing.joshwilliams-research.workers.dev";
const url = site + "/oauth/shop/";
function setup() {
  const sessions = new Map();
  const env = {
    SHOP_CLIENT_ID: "client",
    SHOP_CLIENT_SECRET: "secret",
    SHOP_DIRECT: "enabled",
    SHOP_LIMIT: { limit: async () => ({ success: true }) },
    SHOP_SESSIONS: {
      idFromName: (name) => name,
      get(id) {
        if (!sessions.has(id)) {
          const storage = new Map();
          storage.transaction = (fn) => fn(storage);
          storage.put = (key, value) =>
            storage.set(key, structuredClone(value));
          storage.setAlarm = vi.fn();
          storage.deleteAll = () => storage.clear();
          sessions.set(id, new ShopSession({ storage }, env));
        }
        return sessions.get(id);
      },
    },
  };
  return (action, cookie = "", data, origin = site) =>
    shopSession(
      new Request(url + action, {
        method: data ? "POST" : "GET",
        headers: {
          Cookie: cookie,
          Origin: origin,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      }),
      env,
    );
}
afterEach(() => vi.unstubAllGlobals());
test("disabled checkout and cross-origin posts never invoke a session", async () => {
  expect(
    await (await shopSession(new Request(url + "status"), {})).json(),
  ).toEqual({ enabled: false });
  expect(
    (await shopSession(new Request(url + "approve", { method: "POST" }), {}))
      .status,
  ).toBe(403);
  expect((await setup()("start", "", {}, "https://other.example")).status).toBe(
    403,
  );
});
test("Shop login, review, explicit payment and logout stay bound to one browser", async () => {
  const request = setup();
  const start = await request("start", "", {});
  const cookie = start.headers.get("set-cookie").split(";")[0];
  const redirect = new URL(start.headers.get("location"));
  expect(redirect.origin).toBe("https://accounts.shop.app");
  expect(redirect.searchParams.get("code_challenge_method")).toBe("S256");
  expect(redirect.href).not.toContain("secret");
  const back = "callback?code=abc&state=" + redirect.searchParams.get("state");
  expect((await request(back + "wrong", cookie)).status).toBe(403);
  const variant = {
    id: "gid://shopify/ProductVariant/345",
    title: "Weekend bag",
    seller: {
      name: "Sample",
      id: "gid://shopify/Shop/123",
      domain: "sample.myshopify.com",
      url: "https://sample.example",
    },
    url: "https://sample.example/products/weekend?variant=345",
    options: [],
    price: { currency: "USD", amount: 2500 },
    availability: { available: true },
  };
  const data = { products: [{ variants: [variant] }] };
  const c = {
    id: "cart",
    status: "ready_for_complete",
    currency: "USD",
    line_items: [{ quantity: 1, item: { id: variant.id, price: 2500 } }],
    totals: [{ type: "total", amount: 2700 }],
    continue_url: "https://sample.myshopify.com/cart/c/test",
    messages: [
      {
        type: "warning",
        code: "checkout_summary",
        content_type: "markdown",
        content: "**Pay $27?**",
      },
    ],
    payment: {
      instruments: [
        {
          id: "saved",
          handler_id: "shop_pay",
          type: "shop_pay",
          display: { description: "Visa 1234" },
          credential: { token: "sensitive" },
        },
      ],
    },
  };
  const calls = [];
  vi.stubGlobal("fetch", async (endpoint, init) => {
    if (endpoint === "https://accounts.shop.app/oauth/token")
      return Response.json({
        access_token: "hidden",
        token_type: "Bearer",
        expires_in: 900,
      });
    if (
      endpoint !== "https://mcp.shop.com/" ||
      init.headers.Authorization !== "Bearer hidden"
    )
      throw Error();
    const { name } = JSON.parse(init.body).params;
    calls.push(name);
    return Response.json({
      result: {
        structuredContent:
          name === "lookup_catalog"
            ? data
            : name === "complete_checkout"
              ? { id: "cart", status: "completed", order: { id: "receipt" } }
              : c,
      },
    });
  });
  expect((await request(back, cookie)).status).toBe(200);
  expect((await request(back, cookie)).status).toBe(403);
  expect(await (await request("status", cookie)).json()).toEqual({
    enabled: true,
    connected: true,
  });
  const review = await (
    await request("prepare", cookie, {
      ...normalize(data, 3000)[0],
      limit: 3000,
    })
  ).json();
  expect(review.status).toBe("review");
  expect(JSON.stringify(review)).not.toMatch(/sensitive|hidden/);
  const approval = { ...review, method: 0 };
  expect((await request("approve", "", approval)).status).toBe(403);
  expect(calls).toEqual(["lookup_catalog", "create_checkout"]);
  expect(
    (await (await request("approve", cookie, approval)).json()).orderId,
  ).toBe("receipt");
  expect((await request("approve", cookie, approval)).status).toBe(409);
  expect(calls.filter((n) => n === "complete_checkout")).toHaveLength(1);
  await request("disconnect", cookie, {});
  expect((await (await request("status", cookie)).json()).connected).toBe(
    false,
  );
});
