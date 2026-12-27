import { measure } from "./provider-observer.mjs";
import { holdout, stats } from "../src/holdout.ts";
import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
const models = ["kimi-k3", "glm-5.3"];
function valid(labels) {
  return (
    Array.isArray(labels) &&
    labels.length === holdout.length &&
    labels.every((l) => typeof l === "boolean")
  );
}
export async function evaluate(model) {
  if (!models.includes(model))
    throw Error("Invalid model. Choose kimi-k3 or glm-5.3.");
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw Error("Missing HEDRA_API_KEY");
  const input = holdout.map(({ order, ref, expected, amount }) => ({
    order,
    ref,
    expected,
    amount,
  }));
  const start = performance.now();
  const result = await measure("evaluation", model, async () => {
    const response = await fetch("https://api.hedra.com/v3/chat/completions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        reasoning_effort: "low",
        max_tokens: 1200,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "user",
            content:
              "Compare synthetic purchase orders with invoices. Match only when order equals ref and expected equals amount. Return JSON with one key labels containing an ordered array of six booleans. " +
              JSON.stringify(input),
          },
        ],
      }),
    });
    if (!response.ok) throw Error("Provider HTTP " + response.status);
    return response.json();
  });
  const latencyMs = Math.round(performance.now() - start);
  let labels = null;
  try {
    const parsed = JSON.parse(result.choices[0].message.content);
    if (valid(parsed.labels)) labels = parsed.labels;
  } catch {
    /* record unusable responses without model text */
  }
  return {
    version: 1,
    model,
    latencyMs,
    labels,
    tokens: Number.isSafeInteger(result.usage?.total_tokens)
      ? result.usage.total_tokens
      : null,
  };
}
export function compare(reports, threshold) {
  return reports.map(({ version, model, latencyMs, labels, tokens }) => {
    if (
      version !== 1 ||
      !models.includes(model) ||
      !Number.isSafeInteger(latencyMs) ||
      latencyMs < 0 ||
      !(tokens === null || (Number.isSafeInteger(tokens) && tokens >= 0)) ||
      !(labels === null || valid(labels))
    )
      throw Error("Invalid evaluation report");
    if (!labels)
      return { model, latencyMs, tokens, usable: 0, malformed: true };
    const falsePass = holdout.filter((r, i) => !r.valid && labels[i]).length;
    const falseHold = holdout.filter((r, i) => r.valid && !labels[i]).length;
    return {
      model,
      latencyMs,
      tokens,
      usable: labels.length,
      correct: stats(threshold, labels).correct,
      falsePass,
      falseHold,
    };
  });
}
export function compareFiles(files, threshold) {
  if (!files.length) throw Error("Supply evaluation files");
  const { falsePass, falseHold } = stats(threshold, []);
  return [
    {
      model: "threshold " + threshold,
      correct: holdout.length - falsePass - falseHold,
      falsePass,
      falseHold,
    },
    ...compare(
      files.map((file) => JSON.parse(readFileSync(file, "utf8"))),
      threshold,
    ),
  ];
}
