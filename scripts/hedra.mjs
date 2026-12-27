import { measure } from "./provider-observer.mjs";
import { summary, stress, transcript } from "../src/stress.ts";
import { setTimeout as wait } from "node:timers/promises";
import { writeFileSync } from "node:fs";

const speech = "/models/elevenlabs-v3";
function api(path, body) {
  const op = path.endsWith("completions")
    ? "challenge"
    : path.endsWith("estimate")
      ? "estimate"
      : path.endsWith("voices")
        ? "catalog"
        : path === speech
          ? "submit"
          : "poll";
  return measure(op, op === "challenge" ? "kimi-k3" : "elevenlabs-v3", () =>
    send(path, body),
  );
}
async function send(path, body) {
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw Error("Missing HEDRA_API_KEY");
  const response = await fetch("https://api.hedra.com/v3" + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: (path === "/chat/completions" ? "Bearer " : "Key ") + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error("Provider HTTP " + response.status);
  return response.json();
}

export async function challenge(run) {
  const stats = summary(run);
  const result = await api("/chat/completions", {
    model: "kimi-k3",
    reasoning_effort: "none",
    max_tokens: 600,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "user",
        content:
          'Stress-test a synthetic invoice match classifier (pass if match >= threshold). Return only JSON {"cases":[{"match":70,"verified":true}]} with six distinct integer scores from 0 through 100 on both sides of the threshold. Include difficult borderline examples and both true and false hypothetical verification labels. Summary: ' +
          JSON.stringify(stats),
      },
    ],
  });
  const { rows } = stress(run, JSON.parse(result.choices[0].message.content));
  return {
    version: 1,
    policy: run.policy,
    model: "kimi-k3",
    stats,
    cases: rows.map(({ match, verified }) => ({ match, verified })),
  };
}

export function voiceBody(run) {
  const voice_id = process.env.HEDRA_VOICE_ID;
  if (!voice_id) throw Error("Missing HEDRA_VOICE_ID");
  return {
    input: {
      voice_id,
      text: transcript(run),
    },
  };
}
export const voices = () => api(speech + "/voices");
export const estimate = (run) => api(speech + "/estimate", voiceBody(run));
export async function narrate(run) {
  const { job_id } = await api(speech, voiceBody(run));
  if (!valid(job_id)) throw Error("Invalid job response");
  console.error("Resume with npm run review -- audio " + job_id);
  return audio(job_id);
}
const valid = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(id);
export async function audio(id) {
  if (!valid(id)) throw Error("Invalid job ID");
  const path = "/jobs/" + id;
  for (let n = 0; n < 30; n++) {
    const { status } = await api(path + "/status");
    if (status === "FAILED") throw Error("Provider job failed");
    if (status === "COMPLETED") {
      const output = (await api(path)).outputs?.[0];
      if (
        output?.status !== "COMPLETED" ||
        new URL(output.url).protocol !== "https:"
      )
        throw Error("Invalid or expired audio");
      const bytes = await measure("download", "elevenlabs-v3", async () => {
        const res = await fetch(output.url, {
          signal: AbortSignal.timeout(30000),
        });
        if (!res.ok) throw Error("Provider download failed");
        return Buffer.from(await res.arrayBuffer());
      });
      const wav =
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WAVE";
      const mp3 =
        bytes.toString("ascii", 0, 3) === "ID3" ||
        (bytes[0] === 255 && (bytes[1] & 224) === 224);
      if (!wav && !mp3) throw Error("Invalid audio format");
      const file = "brief-" + id + (wav ? ".wav" : ".mp3");
      writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
      return file;
    }
    await wait(2000);
  }
  throw Error("Provider still processing. Resume with audio and the job ID.");
}
