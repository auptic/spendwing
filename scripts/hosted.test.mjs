import { shop } from "../hosted-order.mjs";
import { practiceClient } from "../practice.mjs";
import { test, expect, vi } from "vitest";
import { WalletSession, hosted } from "../hosted-link.mjs";
const site = "https://spendwing.joshwilliams-research.workers.dev";
function session() {
  const data = new Map();
  const storage = {
    get: (k) => structuredClone(data.get(k)),
    put: (k, v) => data.set(k, structuredClone(v)),
    delete: (k) =>
      Array.isArray(k) ? k.forEach((key) => data.delete(key)) : data.delete(k),
    setAlarm: () => {},
    sync: () => {},
    deleteAll: () => data.clear(),
  };
  const server = new WalletSession(
    { storage },
    { LINK_CLIENT_ID: "demo", LINK_PUBLISHABLE_KEY: "pk_live_example" },
  );
  const send = async (op, args = {}) =>
    (
      await server.fetch(
        new Request(site + "/oauth/link/practice", {
          method: "POST",
          body: JSON.stringify({ op, ...args }),
        }),
      )
    ).json();
  return { send, server, data };
}
test("separate shoppers, all-in cap, reapproval and replay protection", async () => {
  const { send } = session();
  const { offers } = await send("search", {
    query: "headphones",
    budget: "90",
  });
  expect(offers).toHaveLength(1);
  expect((await session().send("prepare", { key: offers[0].key })).error).toBe(
    true,
  );
  const draft = await send("prepare", { key: offers[0].key });
  expect(draft.amount).toBe(8400);
  const over = await send("ship", { ...draft, option: "fast" });
  expect(over.amount).toBeUndefined();
  expect((await send("authorize", over)).error).toBe(true);
  const fixed = await send("ship", { ...over, option: "standard" });
  expect((await send("authorize", draft)).error).toBe(true);
  const pending = await send("authorize", fixed);
  expect(pending.phase).toBe("pending");
  const finish = () =>
    send("finish", { checkout: pending.checkout, decision: "approve" });
  expect((await finish()).phase).toBe("completed");
  expect((await finish()).error).toBe(true);
  expect((await send("status")).phase).toBe("completed");
  expect((await session().send("status")).phase).toBeUndefined();
});
test("practice refusal never completes an order", async () => {
  const { send } = session();
  const { offers } = await send("search", { query: "earbuds", budget: "100" });
  const draft = await send("prepare", { key: offers[1].key });
  const pending = await send("authorize", draft);
  expect((await send("finish", pending)).phase).toBe("denied");
  expect(
    (await send("finish", { ...pending, decision: "approve" })).error,
  ).toBe(true);
});
test("OAuth checks state before exchange, no browser token, no cross origin writes", async () => {
  const { server, data } = session();
  const flow = await server.fetch(
    new Request(site + "/oauth/link/connect", { method: "POST" }),
  );
  const q = new URL(flow.headers.get("location")).searchParams;
  expect(q.get("code_challenge_method")).toBe("S256");
  expect(q.get("redirect_uri")).toBe(site + "/oauth/link/callback");
  const callback = (state) =>
    server.fetch(
      new Request(site + "/oauth/link/callback?code=test&state=" + state),
    );
  server.auth = vi.fn(async () => ({
    access_token: "private",
    refresh_token: "rotating",
    scope: "payment_methods.agentic",
    expires_in: 3600,
  }));
  await callback("wrong");
  expect(server.auth).not.toHaveBeenCalled();
  const r = await callback(q.get("state"));
  expect(r.headers.get("location")).toBe(site + "/#purchase");
  expect(data.get("wallet").access_token).toBe("private");
  await callback(q.get("state"));
  expect(server.auth).toHaveBeenCalledTimes(1);
  expect(
    (
      await hosted(
        new Request(site + "/oauth/link/wallet", { method: "POST" }),
        {},
      )
    ).status,
  ).toBe(403);
});

function walletHarness() {
  const { server, data } = session();
  const env = server.env;
  Object.assign(env, {
    LINK_CLIENT_SECRET: "server-only",
    LINK_ENABLED: "true",
    WALLETS: {
      newUniqueId: () => "a".repeat(64),
      idFromString: (id) => id,
      get: () => server,
    },
  });
  const post = (op, cookie = "", origin = site) =>
    hosted(
      new Request(
        site + "/oauth/link/" + (op === "connect" ? "connect" : "wallet"),
        {
          method: "POST",
          headers: {
            Origin: origin,
            Cookie: cookie,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ op }),
        },
      ),
      env,
    );
  async function start() {
    const r = await post("connect");
    const cookie = r.headers.get("set-cookie");
    expect(cookie).toMatch(
      /^__Host-sw-wallet=[a-f0-9]{64}; Path=\/; Max-Age=3600; HttpOnly; Secure; SameSite=Lax$/,
    );
    const url = new URL(r.headers.get("location"));
    expect(url.origin + url.pathname).toBe("https://login.link.com/auth");
    expect(url.searchParams.get("scope")).toBe("payment_methods.agentic");
    expect(url.href).not.toContain(env.LINK_CLIENT_SECRET);
    const state = url.searchParams.get("state"),
      sid = cookie.split(";")[0];
    const callback = (query = "code=one", id = sid) =>
      hosted(
        new Request(
          site + "/oauth/link/callback?state=" + state + "&" + query,
          { headers: { Cookie: id } },
        ),
        env,
      );
    return { callback, state, sid, url };
  }
  return { post, start, env, server, data };
}
const tokens = {
  access_token: "hidden-access",
  refresh_token: "hidden-refresh",
  expires_in: 3600,
  token_type: "Bearer",
  scope: "payment_methods.agentic userinfo:read",
};
test("hosted browser flow, PKCE, credential isolation, rotation, gateway gate and revocation", async () => {
  const { post, start, env, data } = walletHarness();
  const mock = vi.fn(async (_url, opts) =>
    Response.json(
      opts.body.get("grant_type") === "refresh_token"
        ? { ...tokens, refresh_token: "rotated" }
        : tokens,
    ),
  );
  vi.stubGlobal("fetch", mock);
  try {
    const { callback, sid, url } = await start();
    expect((await callback("code=one", "")).headers.get("location")).toMatch(
      /failed$/,
    );
    expect(mock).not.toHaveBeenCalled();
    const response = await callback();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(site + "/#purchase");
    expect(response.headers.get("cache-control")).toBe("no-store");
    const [endpoint, opts] = mock.mock.calls[0];
    expect(endpoint).toBe("https://login.link.com/auth/token");
    expect(opts.headers.Authorization).toBe(
      "Bearer " + env.LINK_PUBLISHABLE_KEY,
    );
    expect(opts.body.get("client_secret")).toBe(env.LINK_CLIENT_SECRET);
    expect(opts.body.get("redirect_uri")).toBe(
      url.searchParams.get("redirect_uri"),
    );
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(opts.body.get("code_verifier")),
    );
    expect(Buffer.from(digest).toString("base64url")).toBe(
      url.searchParams.get("code_challenge"),
    );
    const status = await post("status", sid);
    expect(await status.json()).toEqual({
      connected: true,
      available: true,
      checkoutEnabled: false,
      until: data.get("wallet").until,
    });
    expect((await post("search", sid)).status).toBe(403);
    expect((await post("disconnect", sid, "https://example.com")).status).toBe(
      403,
    );
    data.get("wallet").refreshAt = 0;
    env.LINK_UCP_ENABLED = "true";
    expect((await (await post("status", sid)).json()).checkoutEnabled).toBe(
      true,
    );
    expect(mock.mock.calls[1][1].body.get("refresh_token")).toBe(
      "hidden-refresh",
    );
    const end = await post("disconnect", sid);
    expect(end.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(mock.mock.calls[2][0]).toBe("https://login.link.com/auth/revoke");
    expect(mock.mock.calls[2][1].body.get("token")).toBe("rotated");
    expect(data.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("configuration fails closed, rejects denied, stale and ambiguous callbacks, revokes partial grants", async () => {
  const { env, server, start, data, post } = walletHarness();
  env.LINK_ENABLED = "false";
  expect(await (await post("status")).json()).toEqual({ available: false });
  env.LINK_ENABLED = "true";
  server.auth = vi.fn(async () => ({ ...tokens, scope: "userinfo:read" }));
  const denied = await start();
  expect(
    (await denied.callback("error=access_denied&code=ignored")).headers.get(
      "location",
    ),
  ).toMatch(/cancelled$/);
  await denied.callback();
  const stale = await start();
  data.get("flow").until = 0;
  await stale.callback();
  const dupe = await start();
  await dupe.callback("code=a&code=b");
  expect(server.auth).not.toHaveBeenCalled();
  const partial = await start();
  expect((await partial.callback()).headers.get("location")).toMatch(/failed$/);
  expect(server.auth).toHaveBeenLastCalledWith("revoke", {
    token: tokens.refresh_token,
    token_type_hint: "refresh_token",
  });
  expect(data.has("wallet")).toBe(false);
});
test("expired grant is unusable even when Link revocation needs a retry", async () => {
  const { start, server, data, post } = walletHarness();
  server.auth = vi
    .fn()
    .mockResolvedValueOnce(tokens)
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce(undefined);
  const { callback, sid } = await start();
  await callback();
  data.get("wallet").until = 0;
  await server.alarm();
  expect(data.has("wallet")).toBe(false);
  expect(data.get("revoking").token).toBe(tokens.refresh_token);
  expect((await post("search", sid)).status).toBe(409);
  await server.alarm();
  expect(data.size).toBe(0);
});

test("one instruction buys the saved offer once and confirms the merchant receipt", async () => {
  const { send, data } = session();
  const { offers } = await send("search", {
    query: "headphones",
    budget: "84",
  });
  const args = {
    key: offers[0].key,
    limit: 8400,
    amount: 1,
    business: "other",
  };
  expect((await send("buy", { ...args, limit: 8401 })).error).toBe(true);
  const receipt = await send("buy", args);
  expect(receipt).toMatchObject({
    phase: "completed",
    delegated: true,
    amount: 8400,
    merchant: "Local Audio",
  });
  expect(data.get("request")).toMatchObject({
    network_id: "sample_0",
    payment_details: "sample_balance",
    use_approval_policy: true,
    request_approval: false,
    amount: 8400,
  });
  expect((await send("status")).checkout).toBe(receipt.checkout);
  expect((await send("buy", args)).error).toBe(true);
  await send("reset");
  expect((await send("buy", args)).error).toBe(true);
});

test("tax above cap stops delegated checkout before requesting payment", async () => {
  const { send, data } = session();
  const { offers } = await send("search", {
    query: "earbuds",
    budget: "83.99",
  });
  const result = await send("buy", {
    key: offers[0].key,
    limit: 8399,
    decision: "approve",
  });
  expect(result.blocked).toBe("quote");
  expect(data.has("request")).toBe(false);
  expect((await send("authorize", await send("status"))).error).toBe(true);
});

async function delegatedOrder() {
  const { server } = session();
  const client = practiceClient(server.db);
  const execute = (input, enabled = true) =>
    shop(client, server.db, input, false, enabled);
  const { offers } = await execute({
    op: "search",
    query: "earbuds",
    budget: "100",
  });
  const buy = (enabled) =>
    execute({ op: "buy", key: offers[0].key, limit: 10000 }, enabled);
  const complete = vi.spyOn(client.ucp, "completeCheckout");
  return { client, execute, buy, complete };
}
test("live delegation disabled, insufficient funds and policy restrictions stop submission", async () => {
  for (const reason of ["disabled", "balance", "policy", "pending"]) {
    const { client, buy, complete } = await delegatedOrder();
    const request = vi.spyOn(client.spendRequests, "create");
    if (reason === "disabled") await expect(buy(false)).rejects.toThrow();
    else {
      if (reason === "balance") client.paymentMethods.list = async () => [];
      if (reason === "policy")
        client.approvalPolicy.retrieve = async () => ({ rules: [] });
      if (reason === "pending")
        request.mockImplementation(async (p) => ({
          ...p,
          id: "request",
          status: "pending_approval",
        }));
      const result = await buy();
      if (reason === "pending") expect(result.phase).toBe("not_approved");
      else expect(result.blocked).toBe("policy");
    }
    if (reason !== "pending") expect(request).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  }
});
test("recheck detects changing destination before delegated submission", async () => {
  const { client, buy, complete } = await delegatedOrder();
  const retrieve = client.spendRequests.retrieve;
  client.spendRequests.retrieve = async () => {
    const c = await client.ucp.retrieveCheckout();
    c.fulfillment.methods[0].selected_destination_id = "other";
    client.ucp.retrieveCheckout = async () => c;
    return retrieve();
  };
  await expect(buy()).rejects.toThrow("Checkout changed");
  expect(complete).not.toHaveBeenCalled();
});
test("lost response reconciles without repeating delegated submission", async () => {
  const { client, buy, execute } = await delegatedOrder();
  const submit = client.ucp.completeCheckout;
  client.ucp.completeCheckout = vi.fn(async () => {
    await submit();
    throw Error("timeout");
  });
  await expect(buy()).rejects.toThrow("timeout");
  await expect(buy()).rejects.toThrow();
  expect((await execute({ op: "status" })).phase).toBe("completed");
  expect(client.ucp.completeCheckout).toHaveBeenCalledTimes(1);
});
