import type { Run } from "../convex/engine.ts";

export function summary(run: Run) {
  const paid = run.rows.filter((row) => row.paid).length;
  return {
    cycles: run.rows.length,
    paid,
    held: run.rows.length - paid,
    threshold: run.threshold,
    accuracy: run.score,
  };
}

export function stress(run: Run, reply: unknown) {
  const { cases } = reply as { cases: { match: number; verified: boolean }[] };
  if (
    !Array.isArray(cases) ||
    cases.length !== 6 ||
    cases.some(
      (c) =>
        !Number.isInteger(c.match) ||
        c.match < 0 ||
        c.match > 100 ||
        typeof c.verified !== "boolean",
    ) ||
    new Set(cases.map((c) => c.match)).size !== 6 ||
    !cases.some((c) => c.match < run.threshold) ||
    !cases.some((c) => c.match >= run.threshold)
  )
    throw Error("Invalid challenge set");
  const initial = run.rows[0].previous;
  const rows = cases.map(({ match, verified }) => ({
    match,
    verified,
    initialPass: match >= initial,
    pass: match >= run.threshold,
  }));
  return {
    initial,
    rows,
    before: rows.filter((c) => c.initialPass === c.verified).length,
    after: rows.filter((c) => c.pass === c.verified).length,
  };
}

export function transcript(run: Run) {
  const s = summary(run);
  return `Spendwing sandbox. Across ${s.cycles} invoice cycles, ${s.paid} passed and ${s.held} were held. The final match threshold was ${s.threshold} out of one hundred. The classifier matched ${s.accuracy} of one hundred synthetic validation labels. No real payments were made.`;
}
