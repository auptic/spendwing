import Link from "@stripe/link-sdk";
import { shop } from "./hosted-order.mjs";
import { practiceClient } from "./practice.mjs";
const site = "https://spendwing.joshwilliams-research.workers.dev";
const callback = site + "/oauth/link/callback";
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};
const json = (data, status = 200) => Response.json(data, { status, headers });
const home = site + "/#purchase";
const failed = home + "?link=failed";
const paymentScope = "payment_methods.agentic";
const hour = 3600000;
const clearCookie =
  "__Host-sw-wallet=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
function redirect(to) {
  const h = new Headers({ ...headers, Location: to });

  return new Response(null, { status: 303, headers: h });
}
const enabled = (e) =>
  Boolean(
    e.LINK_CLIENT_ID &&
    e.LINK_CLIENT_SECRET &&
    e.LINK_PUBLISHABLE_KEY?.startsWith("pk_live_") &&
    e.LINK_ENABLED === "true",
  );
export async function hosted(request, e) {
  const u = new URL(request.url);
  const returning =
    u.pathname === "/oauth/link/callback" && request.method === "GET";
  if (
    !returning &&
    (request.method !== "POST" ||
      request.headers.get("Origin") !== u.origin ||
      request.headers.get("Sec-Fetch-Site") === "cross-site")
  )
    return json({}, 403);
  if (
    !returning &&
    ![
      "/oauth/link/practice",
      "/oauth/link/wallet",
      "/oauth/link/connect",
    ].includes(u.pathname)
  )
    return json({}, 404);
  const practice = u.pathname === "/oauth/link/practice";
  const name = practice ? "__Host-sw-practice" : "__Host-sw-wallet";
  const sid = request.headers
    .get("Cookie")
    ?.split(/; */)
    .find((v) => v.startsWith(name + "="))
    ?.slice(name.length + 1);
  const ready = enabled(e) && u.origin === site && Boolean(e.WALLETS);
  const start = u.pathname === "/oauth/link/connect";
  if (!practice && !ready)
    return returning || start ? redirect(home) : json({ available: false });
  const existing = sid && /^[a-f0-9]{64}$/.test(sid);
  if (!existing && !start && !practice)
    return returning
      ? redirect(failed)
      : json({ available: true, connected: false });
  if (
    !returning &&
    !start &&
    request.headers.get("Content-Type") !== "application/json"
  )
    return json({}, 400);
  let id;
  try {
    id = existing ? e.WALLETS.idFromString(sid) : e.WALLETS.newUniqueId();
  } catch {
    return returning || start ? redirect(failed) : json({}, 400);
  }
  let res;
  try {
    res = await e.WALLETS.get(id).fetch(request);
  } catch {
    return returning || start ? redirect(failed) : json({ error: true }, 503);
  }
  if ((returning || start) && res.status !== 303) return redirect(failed);
  const out = new Response(res.body, res);
  if ((!existing || start) && res.status < 400)
    out.headers.set(
      "Set-Cookie",
      name +
        "=" +
        id.toString() +
        "; Path=/; Max-Age=3600; HttpOnly; Secure; SameSite=Lax",
    );
  return out;
}
export class WalletSession {
  constructor(ctx, env) {
    this.db = ctx.storage;
    this.env = env;
  }
  async auth(path, body) {
    const e = this.env;
    const r = await fetch("https://login.link.com/auth/" + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Bearer " + e.LINK_PUBLISHABLE_KEY },
      body: new URLSearchParams({
        ...body,
        client_id: e.LINK_CLIENT_ID,
        client_secret: e.LINK_CLIENT_SECRET,
      }),
    });
    if (!r.ok) {
      if (
        r.status === 400 &&
        (await r.json().catch(() => null))?.error === "invalid_grant"
      )
        return null;
      throw Error("Link unavailable");
    }
    if (path === "token") return r.json();
  }
  // Lock out access before network I/O. Failed revocations retain only a
  // refresh token for bounded retries, never an order or a usable session.
  async retire(token, retries = 0) {
    if (!token) {
      await this.db.deleteAll();
      return true;
    }
    await this.db.setAlarm(Date.now() + 60000 * 2 ** retries);
    await this.db.put("revoking", { token, retries });
    await this.db.delete(["wallet", "order", "offers", "flow"]);
    try {
      await this.auth("revoke", { token, token_type_hint: "refresh_token" });
    } catch {
      if (retries < 6) {
        await this.db.put("revoking", { token, retries: retries + 1 });
        return false;
      }
      console.error("Link revocation retries exhausted");
      await this.db.deleteAll();
      return false;
    }
    await this.db.deleteAll();
    return true;
  }
  async alarm() {
    if (this.busy) return this.db.setAlarm(Date.now() + 15000);
    this.busy = true;
    try {
      const pending = await this.db.get("revoking");
      if (pending) return await this.retire(pending.token, pending.retries);
      const wallet = await this.db.get("wallet");
      const until = wallet?.until ?? (await this.db.get("flow"))?.until;
      if (until > Date.now()) return await this.db.setAlarm(until);
      await this.retire(wallet?.refresh_token);
    } finally {
      this.busy = false;
    }
  }
  async saveTokens(t, until, previous) {
    if (
      !t ||
      typeof t.access_token !== "string" ||
      !t.access_token ||
      typeof t.refresh_token !== "string" ||
      !t.refresh_token ||
      (t.token_type && String(t.token_type).toLowerCase() !== "bearer") ||
      typeof t.scope !== "string" ||
      !t.scope.split(/[ ,]+/).includes(paymentScope) ||
      !Number.isSafeInteger(t.expires_in) ||
      t.expires_in <= 60 ||
      until <= Date.now()
    ) {
      await this.retire(t?.refresh_token || previous);
      return null;
    }
    const wallet = {
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      until,
      refreshAt: Date.now() + (t.expires_in - 60) * 1000,
    };
    await this.db.put("wallet", wallet);
    await this.db.setAlarm(until);
    await this.db.sync();
    return wallet;
  }
  async fetch(request) {
    if (this.busy) return json({}, 409);
    this.busy = true;
    const u = new URL(request.url),
      db = this.db;
    try {
      const practice = u.pathname === "/oauth/link/practice";
      const mode = await db.get("practice");
      if (mode !== undefined && mode !== practice) return json({}, 403);
      if (mode === undefined) await db.put("practice", practice);
      if (await db.get("revoking")) return json({ error: true }, 409);
      let wallet = await db.get("wallet");
      if (u.pathname === "/oauth/link/connect") {
        if (wallet) return redirect(home);
        const state = crypto.randomUUID(),
          verifier = crypto.randomUUID() + crypto.randomUUID();
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(verifier),
        );
        const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replaceAll("=", "");
        await db.setAlarm(Date.now() + 600000);
        const started = Date.now();
        await db.put("flow", {
          state,
          verifier,
          started,
          until: started + 600000,
        });
        return redirect(
          "https://login.link.com/auth?" +
            new URLSearchParams({
              key: this.env.LINK_PUBLISHABLE_KEY,
              client_id: this.env.LINK_CLIENT_ID,
              redirect_uri: callback,
              response_type: "code",
              scope: paymentScope,
              state,
              code_challenge: challenge,
              code_challenge_method: "S256",
            }),
        );
      }
      if (u.pathname === "/oauth/link/callback") {
        const f = await db.get("flow"),
          q = u.searchParams;
        if (
          !f ||
          q.getAll("state").length !== 1 ||
          f.state !== q.get("state") ||
          wallet
        )
          return redirect(failed);
        await db.delete("flow");
        if (f.until <= Date.now()) return redirect(failed);
        if (q.has("error"))
          return redirect(
            q.get("error") === "access_denied"
              ? home + "?link=cancelled"
              : failed,
          );
        const code = q.get("code");
        if (!code || q.getAll("code").length !== 1) return redirect(failed);
        const t = await this.auth("token", {
          grant_type: "authorization_code",
          code,
          redirect_uri: callback,
          code_verifier: f.verifier,
        });
        const saved = await this.saveTokens(t, f.started + hour);
        return redirect(saved ? home : failed);
      }
      const input = await request.json();
      if (practice) await db.setAlarm(Date.now() + hour);
      else {
        const disconnected = (pending = false) => {
          const response = json({
            available: true,
            connected: false,
            revocationPending: pending,
          });
          response.headers.set("Set-Cookie", clearCookie);
          return response;
        };
        if (
          input.op === "disconnect" ||
          (wallet && wallet.until <= Date.now())
        ) {
          return disconnected(!(await this.retire(wallet?.refresh_token)));
        }
        if (!wallet) return json({ available: true, connected: false });
        if (!wallet.refreshAt || Date.now() >= wallet.refreshAt) {
          const t = await this.auth("token", {
            grant_type: "refresh_token",
            refresh_token: wallet.refresh_token,
          });
          wallet = await this.saveTokens(t, wallet.until, wallet.refresh_token);
          if (!wallet) return disconnected();
        }
        if (this.env.LINK_UCP_ENABLED !== "true") {
          if (input.op !== "status") return json({ error: true }, 403);
          return json({
            available: true,
            connected: true,
            checkoutEnabled: false,
            until: wallet.until,
          });
        }
      }
      const delegated = practice || this.env.LINK_DELEGATED_ENABLED === "true";
      const client = practice
        ? practiceClient(db, input.decision)
        : new Link({ accessToken: wallet.access_token });
      return json({
        available: true,
        connected: !practice,
        checkoutEnabled: true,
        until: wallet?.until,
        delegatedEnabled: delegated,
        ...(await shop(client, db, input, practice, delegated)),
      });
    } catch {
      return u.pathname === "/oauth/link/callback"
        ? redirect(failed)
        : json({ error: true }, 409);
    } finally {
      this.busy = false;
    }
  }
}
