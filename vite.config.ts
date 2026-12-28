import { defineConfig, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import path from "path";
// @ts-expect-error The Worker practice adapter is plain JavaScript.
import { practicePreview } from "./scripts/practice-preview.mjs";
// The browser preview serves static assets without the Cloudflare Worker.
// Forward only guest search and unpaid estimates, never credentials or OAuth.
const guestShopping: Connect.NextHandleFunction = (req, res, next) => {
  const route = req.url;
  if (route !== "/api/ask" && route !== "/api/checkout") return next();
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
  void forward();
  async function forward() {
    const origin = "https://spendwing.joshwilliams-research.workers.dev";
    res.setHeader("Cache-Control", "no-store");
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > (route === "/api/ask" ? 2048 : 4096)) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      const response = await fetch(origin + route, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: Buffer.concat(chunks).toString("utf8"),
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      const json = await response.json();
      res
        .writeHead(response.status, { "Content-Type": "application/json" })
        .end(JSON.stringify(json));
    } catch {
      res.writeHead(502).end();
    }
  }
};

export default defineConfig(({ command }) => {
  const upload =
    command === "build" &&
    process.env.CI === "true" &&
    process.env.SPENDWING_UPLOAD_MAPS === "true";
  const authToken = process.env.SENTRY_AUTH_TOKEN;
  const name = process.env.VITE_SENTRY_RELEASE;
  if (upload && (!authToken || !name))
    throw Error(
      "Private release build requires a Sentry upload credential and release ID",
    );
  return {
    build: { sourcemap: upload ? "hidden" : false },
    plugins: [
      {
        name: "spendwing-guest-shopping",
        configureServer(server) {
          server.middlewares.use(practicePreview);
          server.middlewares.use(guestShopping);
        },
        configurePreviewServer(server) {
          server.middlewares.use(practicePreview);
          server.middlewares.use(guestShopping);
        },
      },
      react(),
      tailwindcss(),
      ...(upload
        ? [
            sentryVitePlugin({
              org: "spendwing",
              project: "spendwing",
              authToken,
              release: { name },
              telemetry: false,
              sourcemaps: { delete: true },
            }),
          ]
        : []),
    ],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  };
});
