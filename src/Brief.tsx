import { getTraceData } from "@sentry/react";
const trace = () => getTraceData()["sentry-trace"];
import { useEffect, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Run } from "../convex/engine";
import { transcript } from "./stress";
import { observe } from "./monitor";
import { Access } from "./access";
import { useContext } from "react";

export function LocalVoice({ text }: { text: string }) {
  const [playing, play] = useState(false);
  const [message, set] = useState("");
  useEffect(() => {
    if (playing) return () => window.speechSynthesis?.cancel();
  }, [playing]);
  function listen() {
    if (playing) {
      play(false);
      return;
    }
    const voice = window.speechSynthesis
      ?.getVoices()
      .find((v) => v.localService && v.lang.startsWith("en"));
    if (!voice) {
      set("No offline English voice available. Use the text on screen.");
      return;
    }
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.onend = () => play(false);
    speech.onerror = () => play(false);
    set("");
    play(true);
    window.speechSynthesis.speak(speech);
  }
  return (
    <>
      <button type="button" onClick={listen}>
        {playing ? "Stop reading" : "Read aloud on device"}
      </button>
      {message && <p role="status">{message}</p>}
    </>
  );
}
function Cloud({ run }: { run: Run }) {
  const input = { policy: run.policy, count: run.rows.length };
  const service = api.narrations;
  const result = useQuery(service.current, input);
  const estimate = useAction(service.quote),
    confirm = useAction(service.confirm),
    playback = useAction(service.playback);
  const [quote, set] = useState<Awaited<ReturnType<typeof estimate>>>();
  const [busy, wait] = useState(false),
    [message, warn] = useState(""),
    [url, load] = useState("");
  const job = result?.job;
  async function perform(
    operation: "estimate" | "narrate" | "playback",
    work: () => Promise<void>,
  ) {
    wait(true);
    warn("");
    try {
      await observe(operation, true, async () => {
        await work();
        return true;
      });
    } catch {
      set(undefined);
      warn(
        "Unable to complete the request. Check access, provider balance and limits. Refresh the estimate before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  if (result === undefined) return <p>Checking reviewer access…</p>;
  if (!result)
    return (
      <p>
        Cloud narration is unavailable for this account. Local playback remains
        available.
      </p>
    );
  return (
    <>
      {!job &&
        (!quote ? (
          <button
            disabled={busy}
            onClick={() =>
              void perform("estimate", async () =>
                set(await estimate({ ...input, trace: trace() })),
              )
            }
          >
            Get Hedra estimate
          </button>
        ) : (
          <>
            <p>
              Estimated cost ${quote.amount.toFixed(4)} USD from the API wallet.
              Review the transcript before submitting. Final charges may vary.
            </p>
            {result.enabled ? (
              <div className="buttons">
                <button
                  disabled={busy}
                  onClick={() =>
                    void perform("narrate", async () => {
                      await confirm({ ...input, ...quote, trace: trace() });
                    })
                  }
                >
                  Confirm paid narration
                </button>
                <button disabled={busy} onClick={() => set(undefined)}>
                  Cancel
                </button>
              </div>
            ) : (
              <p>
                Generation is disabled. The operator has not enabled a spending
                allowance.
              </p>
            )}
          </>
        ))}
      {job && (
        <>
          <p role="status">
            Hedra · {job.state} ·{" "}
            {job.actual === undefined ? "Estimated" : "Billed"} $
            {(job.actual ?? job.estimate).toFixed(4)} USD
          </p>
          {job.state === "uncertain" && (
            <p>Check the provider history. No automatic resubmission.</p>
          )}
          {job.state === "ready" &&
            (url ? (
              <audio
                controls
                preload="none"
                src={url}
                onError={() => {
                  load("");
                  warn("Playback link unavailable. Request a fresh link.");
                }}
              />
            ) : (
              <button
                disabled={busy}
                onClick={() =>
                  void perform("playback", async () =>
                    load(await playback({ id: job.id, trace: trace() })),
                  )
                }
              >
                Load private audio
              </button>
            ))}
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </>
  );
}
export function Brief({ run }: { run: Run }) {
  const cloud = useContext(Access);
  if (!run.rows.length) return null;
  const text = transcript(run);
  return (
    <section className="brief">
      <small>RUN RECEIPT · {run.rows.length} CYCLES</small>
      <h2>Decision briefing</h2>
      <p>{text}</p>
      <LocalVoice text={text} />
      {cloud.signedIn ? (
        <Cloud run={run} />
      ) : (
        <p>
          Local preview · Hedra generation requires a connected reviewer
          account.
        </p>
      )}
    </section>
  );
}
