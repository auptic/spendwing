import { randomUUID } from "node:crypto";
const root = "https://mercator.link/v1/";
async function post(path, body) {
  return fetch(root + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
}
export async function research(call, query, limit) {
  if (!query || query.length > 180)
    throw Error("Provide a public product query up to 180 characters.");
  const plan = {
    nodes: [
      {
        id: "search",
        serviceId: "serper",
        method: "POST",
        path: "/shopping",
        input: { q: query },
        dependsOn: [],
      },
    ],
  };
  const res = await post("quote", JSON.stringify({ plan }));
  if (!res.ok) throw Error("Mercator quote unavailable.");
  const q = await res.json();
  const amount = Math.round(Number(q.totalAmount) * 100);
  if (
    q.currency !== "USD" ||
    !/^\d+(\.\d{1,2})?$/.test(String(q.totalAmount)) ||
    !(amount > 0 && amount <= limit) ||
    !q.quoteToken
  )
    throw Error("Quote is invalid or exceeds the search budget.");
  const attempt = randomUUID();
  const body = JSON.stringify({
    plan,
    quote_token: q.quoteToken,
    approved_total: q.totalAmount,
    idempotency_key: attempt,
  });
  const probe = await post("jobs", body);
  const challenge = probe.headers.get("www-authenticate");
  if (probe.status !== 402 || !challenge)
    throw Error("Missing Mercator challenge.");
  const d = await call("mpp", "decode", "--challenge", challenge);
  const expires = Math.min(
    Date.parse(q.validUntil),
    Date.parse(d.expires),
    Date.now() + 1800000,
  );
  if (
    !d.network_id ||
    d.method !== "stripe" ||
    d.request_json.currency?.toUpperCase() !== "USD" ||
    Number(d.request_json.amount) !== amount ||
    !(expires > Date.now())
  )
    throw Error("Challenge mismatch or expired.");
  return {
    kind: "research",
    business: d.network_id,
    checkout: attempt,
    attempt,
    sku: "serper-shopping",
    amount,
    limit,
    expires,
    body,
    challenge,
    phase: "draft",
  };
}
export async function payResearch(call, o) {
  const result = await call(
    "mpp",
    "pay",
    root + "jobs",
    "--method",
    "POST",
    "--data",
    o.body,
    "--header",
    "Content-Type: application/json",
    "--approved-challenge",
    o.challenge,
    "--spend-request-id",
    o.spend,
  );
  const job =
    typeof result.body === "string" ? JSON.parse(result.body) : result.body;
  if (!/^[a-z0-9_-]+$/i.test(job?.jobId ?? ""))
    throw Error("Check Link before retrying. No confirmed job ID.");
  return job.jobId;
}
export async function jobStatus(id) {
  const r = await fetch(root + "jobs/" + encodeURIComponent(id), {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error("Unable to confirm Mercator job.");
  const job = await r.json();
  return {
    status: job.status,
    results:
      job.status === "succeeded"
        ? (job.results ?? job.outputs ?? job.nodes)
        : undefined,
  };
}
