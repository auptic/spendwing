// Fixed examples independent of the tuning benchmark. The grader derives labels from order fields.
export const holdout = [
  { order: "PO-710", ref: "PO-710", expected: 1470, amount: 1470, score: 72 },
  { order: "PO-023", ref: "PO-032", expected: 800, amount: 800, score: 90 },
  { order: "PO-641", ref: "PO-641", expected: 1225, amount: 1252, score: 61 },
  { order: "PO-408", ref: "PO-408", expected: 1610, amount: 1610, score: 88 },
  { order: "PO-955", ref: "PO-955", expected: 955, amount: 955, score: 66 },
  { order: "PO-107", ref: "PO-107", expected: 1820, amount: 1800, score: 73 },
].map((row) => ({
  ...row,
  valid: row.order === row.ref && row.expected === row.amount,
}));
export function stats(threshold: number, labels: boolean[]) {
  return {
    correct: holdout.filter((r, i) => r.valid === labels[i]).length,
    falsePass: holdout.filter((r) => !r.valid && r.score >= threshold).length,
    falseHold: holdout.filter((r) => r.valid && r.score < threshold).length,
  };
}
