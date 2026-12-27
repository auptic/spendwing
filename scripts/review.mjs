import { scoreDrift, pythonReplay, verifyReplay } from "./drift.mjs";
// Operator-only commands. Never expose service credentials to the browser.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { benchmark, simulate } from "../convex/engine.ts";
const [, , command, file] = process.argv;
function required(name) {
  const value = process.env[name];
  if (!value) throw Error("Missing " + name);
  return value;
}
async function request(url, options) {
  const res = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw Error("Provider HTTP " + res.status);
  return res.json();
}
import * as hedra from "./hedra.mjs";
import { compareFiles, evaluate } from "./evaluation.mjs";
async function review() {
  if (command === "evaluate")
    return JSON.stringify(await evaluate(file), null, 2);
  if (command === "voices") return hedra.voices();
  if (command === "audio") return hedra.audio(file);
  if (command === "catalog") {
    const results = await request(
      "https://treg.to/catalog/search?q=ocr&limit=5",
    );
    return results;
  }
  if (command === "tools") {
    const { Composio } = await import("@composio/core");
    const c = new Composio({ apiKey: required("COMPOSIO_API_KEY") });
    const tools = await c.tools.getRawComposioTools({
      toolkits: ["stripe"],
      limit: 10,
    });
    return tools.map((t) => t.slug);
  }
  if (!file) throw Error("Supply a ledger export.");
  const data = JSON.parse(readFileSync(file, "utf8"));
  const run = simulate(data.rows.length, data.policy);
  if (!isDeepStrictEqual(run, data) || !run.rows.length)
    throw Error("Invalid or empty simulation");
  const rows = benchmark(17);
  switch (command) {
    case "challenge":
      return JSON.stringify(await hedra.challenge(run), null, 2);
    case "estimate":
      return hedra.estimate(run);
    case "narrate":
      return hedra.narrate(run);
    case "compare":
      return compareFiles(process.argv.slice(4), run.threshold);
    case "drift":
      return JSON.stringify(await scoreDrift(run.threshold), null, 2);
    case "score": {
      const { createScorer } = await import("@mastra/core/evals");
      const scorer = createScorer({
        id: "match",
        description: "Fraction of correct invoice matches",
      }).generateScore(
        ({ run }) =>
          run.output.filter((decision, i) => decision === run.input[i]).length /
          run.output.length,
      );
      const scores = [];
      for (const row of run.rows) {
        const result = await scorer.run({
          input: rows.map((x) => x.verified),
          output: rows.map((x) => x.match >= row.threshold),
        });
        scores.push({ cycle: row.id, accuracy: result.score });
      }
      return scores;
    }
    case "payment": {
      const key = required("STRIPE_TEST_KEY");
      if (!/^(rk|sk)_test_/.test(key)) throw Error("Test keys only");
      const row = run.rows.at(-1);
      if (!row.paid) throw Error("Last decision was held.");
      const { default: Stripe } = await import("stripe");
      const stripe = new Stripe(key);
      const result = await stripe.paymentIntents.create(
        {
          amount: row.amount,
          currency: "usd",
          confirm: true,
          off_session: true,
          payment_method: "pm_card_visa",
          automatic_payment_methods: {
            enabled: true,
            allow_redirects: "never",
          },
          metadata: { cycle: String(row.id), simulation: "iterant" },
        },
        {
          idempotencyKey: [
            "iterant-v1",
            run.policy.budget,
            run.policy.limit,
            row.id,
          ].join("-"),
        },
      );
      return {
        status: result.status,
        live: result.livemode,
        amount: result.amount,
      };
    }
    case "replay-local": {
      const { execFileSync } = await import("node:child_process");
      const result = execFileSync("python3", ["-c", pythonReplay()], {
        encoding: "utf8",
        timeout: 10000,
      });
      return verifyReplay({ exitCode: 0, result }, run);
    }
    case "replay": {
      const { Daytona } = await import("@daytonaio/sdk");
      const client = new Daytona({ apiKey: required("DAYTONA_API_KEY") });
      const box = await client.create({
        language: "python",
        networkBlockAll: true,
        ephemeral: true,
        autoStopInterval: 2,
      });
      try {
        const reply = await box.process.codeRun(pythonReplay());
        return verifyReplay(reply, run);
      } finally {
        await client.delete(box);
      }
    }
    case "critique": {
      const result = await request(
        "https://api.hedra.com/v3/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + required("HEDRA_API_KEY"),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "kimi-k3",
            reasoning_effort: "none",
            max_tokens: 900,
            messages: [
              {
                role: "user",
                content:
                  "Suggest one additional synthetic validation case for an invoice agent. No code or financial advice. Current minimum match " +
                  run.threshold +
                  "/100, synthetic accuracy " +
                  run.score +
                  "%.",
              },
            ],
          }),
        },
      );
      return result.choices[0].message.content;
    }
    default:
      throw Error("Unknown command");
  }
}
review()
  .then(console.log)
  .catch((e) => {
    console.error(
      e.name === "Error" &&
        /^(Missing |Supply |Invalid |Test keys|Last decision|Provider |Independent)/.test(
          e.message,
        )
        ? e.message
        : "Review failed. Check command and provider configuration.",
    );
    process.exitCode = 1;
  });
