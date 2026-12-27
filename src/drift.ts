import { benchmark } from "../convex/engine.ts";

export const shifts = Array.from({ length: 21 }, (_, i) => i - 10);

// At threshold t, only scores strictly below t have moved from pass to hold.
// Bucket once per shift, then update both error counts in a single sweep.
export function sweep() {
  const cases = benchmark(17);
  return shifts.map((shift) => {
    const bins = Array.from({ length: 101 }, () => ({ valid: 0, invalid: 0 }));
    let falsePass = 0,
      falseHold = 0;
    for (const { match, verified } of cases) {
      const bin = bins[Math.min(100, Math.max(0, match + shift))];
      if (verified) bin.valid++;
      else {
        bin.invalid++;
        falsePass++;
      }
    }
    return bins.map(({ valid, invalid }, threshold) => {
      const result = {
        shift,
        threshold,
        falsePass,
        falseHold,
        correct: cases.length - falsePass - falseHold,
      };
      falsePass -= invalid;
      falseHold += valid;
      return result;
    });
  });
}
