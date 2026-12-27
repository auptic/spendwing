import { env } from "./_generated/server";
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
const http = httpRouter();
http.route({
  path: "/hedra/webhook",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const key = env.HEDRA_WEBHOOK_PUBLIC_KEY;
    const deny = () => new Response(null, { status: 403 });
    if (!key) return deny();
    const get = (k: string) => req.headers.get("X-Hedra-Webhook-" + k) ?? "";
    const time = get("Timestamp"),
      job = get("Id"),
      event = get("Event"),
      retry = get("Redelivery"),
      signature = get("Signature");
    if (
      !/^\d+$/.test(time) ||
      Math.abs(Date.now() / 1000 - Number(time)) > 300 ||
      !/^\w[\w-]{0,159}$/.test(job) ||
      !["job.completed", "job.failed"].includes(event) ||
      !["true", "false"].includes(retry) ||
      !/^[\da-f]{128}$/i.test(signature)
    )
      return deny();
    try {
      const body = await req.arrayBuffer();
      if (body.byteLength > 262144) return deny();
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", body)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      const message = new TextEncoder().encode(
        [time, job, event, retry, digest].join("\n"),
      );
      const publicKey = await crypto.subtle.importKey(
        "raw",
        Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
        "Ed25519",
        false,
        ["verify"],
      );
      if (
        !(await crypto.subtle.verify(
          "Ed25519",
          publicKey,
          Uint8Array.from(signature.match(/../g)!, (b) => parseInt(b, 16)),
          message,
        ))
      )
        return deny();
      if (JSON.parse(new TextDecoder().decode(body)).job_id !== job)
        return deny();
    } catch {
      return deny();
    }
    await ctx.runMutation(internal.narrations.notify, { job });
    return new Response(null, { status: 204 });
  }),
});
export default http;
