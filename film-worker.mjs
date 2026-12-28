import { shopSession } from "./shop-session.mjs";
export { ShopSession } from "./shop-session.mjs";
import { concierge } from "./concierge.mjs";
export { SearchAllowance } from "./concierge.mjs";
export { GuestCart } from "./shopify.mjs";
import { shopify } from "./shopify.mjs";
import { hosted } from "./hosted-link.mjs";
export { WalletSession } from "./hosted-link.mjs";
// Cloudflare static assets return the entire file for Range requests.
// Handle range requests on the film and keep shopping separate from static assets.
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/oauth/shop/"))
      return shopSession(request, env);
    if (new URL(request.url).pathname === "/api/ask")
      return concierge(request, env);
    if (
      ["/.well-known/ucp", "/api/offers", "/api/checkout", "/mcp"].includes(
        new URL(request.url).pathname,
      )
    )
      return shopify(request, env);
    if (new URL(request.url).pathname.startsWith("/oauth/link/"))
      return hosted(request, env);
    const range = request.headers.get("Range");
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 200 || !["GET", "HEAD"].includes(request.method))
      return asset;

    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    const match =
      request.method === "GET" && range?.match(/^bytes=(\d*)-(\d*)$/);
    const validator = request.headers.get("If-Range");
    if (
      !match ||
      (!match[1] && !match[2]) ||
      (validator &&
        validator !== headers.get("ETag") &&
        validator !== headers.get("Last-Modified"))
    ) {
      return new Response(asset.body, { headers });
    }

    let body = asset.body;
    let size = Number(headers.get("Content-Length"));
    if (!size) {
      body = await asset.arrayBuffer();
      size = body.byteLength;
    }
    const start = match[1]
      ? Number(match[1])
      : Math.max(0, size - Number(match[2]));
    const end =
      match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end) {
      headers.set("Content-Range", "bytes */" + size);
      headers.set("Content-Length", "0");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    if (start !== 0 || end !== size - 1) {
      const data =
        body instanceof ArrayBuffer ? body : await asset.arrayBuffer();
      body = new Uint8Array(data, start, end - start + 1);
    }
    return new Response(body, { status: 206, headers });
  },
};
