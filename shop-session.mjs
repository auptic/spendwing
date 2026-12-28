import { prepareShop, shop } from "./shop-catalog.mjs";
import {
  stagePayment,
  approvePayment,
  proposePermission,
  delegateOffer,
  buyForShopper,
} from "./shop-pay.mjs";

const site = "https://spendwing.joshwilliams-research.workers.dev";
const issuer = "https://accounts.shop.app";
const redirect_uri = site + "/oauth/shop/callback";
const resource = "https://mcp.shop.com";
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
const reply = (data, status = 200) => Response.json(data, { status, headers });
const cookie = (id, age) =>
  "__Host-swshop=" +
  id +
  "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
  age;
const deny = () => reply({ status: "unavailable" }, 403);
const base64 = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const nonce = () => base64(crypto.getRandomValues(new Uint8Array(32)));
export async function shopSession(req, env) {
  const url = new URL(req.url);
  const action = url.pathname.slice("/oauth/shop/".length);
  if (url.origin !== site) return deny();
  const enabled = !!(
    env.SHOP_CLIENT_ID &&
    env.SHOP_CLIENT_SECRET &&
    env.SHOP_DIRECT === "enabled" &&
    env.SHOP_SESSIONS
  );
  if (!enabled) return action === "status" ? reply({ enabled: false }) : deny();
  const read = ["callback", "status"].includes(action);
  if (
    read
      ? req.method !== "GET"
      : req.method !== "POST" || req.headers.get("Origin") !== site
  )
    return deny();
  if (
    ![
      "callback",
      "status",
      "start",
      "prepare",
      "approve",
      "permission",
      "delegate",
      "buy",
      "disconnect",
    ].includes(action)
  )
    return deny();
  if (
    !read &&
    action !== "start" &&
    req.headers.get("content-type") !== "application/json"
  )
    return deny();
  if (
    !(
      await env.SHOP_LIMIT.limit({
        key: "shop:" + req.headers.get("CF-Connecting-IP"),
      })
    ).success
  )
    return reply({}, 429);
  const id =
    action === "start"
      ? nonce()
      : req.headers
          .get("Cookie")
          ?.match(/(?:^|;\s*)__Host-swshop=([\w-]{43})(?:;|$)/)?.[1];
  if (!id)
    return action === "status"
      ? reply({
          enabled: true,
          connected: false,
          ...(env.SHOP_DELEGATED === "enabled" ? { delegated: true } : {}),
        })
      : deny();
  const session = env.SHOP_SESSIONS.get(env.SHOP_SESSIONS.idFromName(id));
  const response = await session.fetch(req);
  if (action !== "start" && action !== "disconnect") return response;
  const out = new Response(response.body, response);
  out.headers.set("Set-Cookie", cookie(id, action === "start" ? 1800 : 0));
  return out;
}

export class ShopSession {
  constructor(ctx, env) {
    this.db = ctx.storage;
    this.env = env;
  }
  async alarm() {
    await this.db.deleteAll();
  }
  async fetch(req) {
    try {
      const { pathname, searchParams: q } = new URL(req.url);
      const action = pathname.split("/").pop();
      const client_id = this.env.SHOP_CLIENT_ID;
      const db = this.db;
      if (action === "start") {
        const state = nonce(),
          verifier = nonce();
        const code_challenge = base64(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(verifier),
            ),
          ),
        );
        const expires = Date.now() + 300000;
        await db.setAlarm(expires);
        await db.put("pending", { state, verifier, expires });
        const args = new URLSearchParams({
          client_id,
          redirect_uri,
          state,
          resource,
          scope: "personal_agent",
          response_type: "code",
          code_challenge,
          code_challenge_method: "S256",
        });
        return new Response(null, {
          status: 303,
          headers: {
            ...headers,
            Location: issuer + "/oauth/authorize?" + args,
          },
        });
      }
      if (action === "callback") {
        const pending = await db.transaction(async (tx) => {
          const p = await tx.get("pending");
          if (
            !p ||
            p.state !== q.get("state") ||
            p.expires <= Date.now() ||
            !q.get("code") ||
            q.has("error") ||
            (q.has("iss") && q.get("iss") !== issuer)
          )
            return;
          await tx.delete("pending");
          return p;
        });
        if (!pending) return deny();
        const r = await fetch(issuer + "/oauth/token", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code: q.get("code"),
            code_verifier: pending.verifier,
            client_id,
            client_secret: this.env.SHOP_CLIENT_SECRET,
            redirect_uri,
            resource,
          }),
        });
        if (!r.ok) return deny();
        const token = await r.json();
        if (
          !token.access_token ||
          token.token_type?.toLowerCase() !== "bearer" ||
          !Number.isFinite(token.expires_in) ||
          token.expires_in <= 0 ||
          (token.scope && !token.scope.split(" ").includes("personal_agent"))
        )
          return deny();
        const expires = Date.now() + Math.min(1500, token.expires_in) * 1000;
        await db.setAlarm(expires);
        await db.put("auth", { access: token.access_token, expires });
        return new Response(
          "Shop connected. Close this tab and return to Spendwing.",
          { headers },
        );
      }
      if (action === "disconnect") {
        await db.deleteAll();
        return reply({ connected: false });
      }
      const auth = await db.get("auth");
      const connected = !!auth && auth.expires > Date.now();
      if (action === "status")
        return reply({
          enabled: true,
          connected,
          ...(connected && this.env.SHOP_DELEGATED === "enabled"
            ? { delegated: true }
            : {}),
        });
      if (!connected || Number(req.headers.get("content-length")) > 16384)
        return deny();
      const call = (name, args) => shop(name, args, auth.access);
      const input = await req.json();
      if (this.env.SHOP_DELEGATED === "enabled") {
        if (action === "permission")
          return reply(await proposePermission(call, input));
        if (action === "delegate")
          return reply(await delegateOffer(db, call, input));
        if (action === "buy")
          return reply(await buyForShopper(db, call, input));
      }
      if (action === "prepare") {
        const result = await prepareShop(input, call);
        if (result)
          return reply(await stagePayment(db, result.c, result.o, input.limit));
      }
      if (action === "approve")
        return reply(await approvePayment(db, call, input));
      return deny();
    } catch {
      return reply({ status: "unavailable" }, 409);
    }
  }
}
