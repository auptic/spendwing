// Vite-only, in-memory practice sessions. No access to provider credentials.
import { WalletSession } from "../hosted-link.mjs";
const sessions = new Map();
export async function practicePreview(req, res, next) {
  if (req.url !== "/oauth/link/practice") return next();
  const host = req.headers.host ?? "";
  if (
    req.method !== "POST" ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"] !== "application/json"
  ) {
    res.writeHead(403).end();
    return;
  }
  try {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) return res.writeHead(413).end();
    }
    const now = Date.now();
    for (const [id, s] of sessions) if (s.expires <= now) sessions.delete(id);
    let id = req.headers.cookie?.match(
      /(?:^|; *)sw-practice=([\da-f-]{36})(?:;|$)/,
    )?.[1];
    if (!sessions.has(id)) {
      if (sessions.size >= 256) return res.writeHead(429).end();
      id = crypto.randomUUID();
      const data = new Map();
      const storage = {
        get: (k) => structuredClone(data.get(k)),
        put: (k, v) => data.set(k, structuredClone(v)),
        delete: (k) => data.delete(k),
        sync() {},
        setAlarm() {},
      };
      sessions.set(id, {
        server: new WalletSession({ storage }, {}),
        expires: now + 3600000,
      });
      res.setHeader(
        "Set-Cookie",
        "sw-practice=" +
          id +
          "; HttpOnly; SameSite=Strict; Path=/oauth/link/practice; Max-Age=3600",
      );
    }
    const result = await sessions
      .get(id)
      .server.fetch(
        new Request("http://" + host + "/oauth/link/practice", {
          method: "POST",
          body,
        }),
      );
    res
      .writeHead(result.status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(await result.text());
  } catch {
    res.writeHead(400).end();
  }
}
