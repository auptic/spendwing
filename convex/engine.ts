export const vendors = ["Orbit Labs", "Forma Cloud", "Northstar", "Vector AI"];
export const usd = (cents: number) => "$" + (cents / 100).toFixed(2);
export type Policy = { budget: number; limit: number };
export const standard = { budget: 25000, limit: 2500 };
// The learner can change only the minimum match score. Hard checks always run first.
export function benchmark(offset: number) {
  return Array.from({ length: 100 }, (_, i) => {
    const match = (i * 37 + offset) % 100;
    const verified = match >= 73 + (i % 5) - 2;
    return { match, verified };
  });
}
export function accuracy(threshold: number, rows = benchmark(17)) {
  return rows.filter((r) => r.match >= threshold === r.verified).length;
}
export function simulate(count: number, policy: Policy = standard) {
  const { budget, limit } = policy;
  if (
    ![budget, limit, count].every(Number.isSafeInteger) ||
    budget < 100 ||
    budget > 100000 ||
    limit < 1 ||
    limit > budget ||
    count < 0 ||
    count > 100
  )
    throw Error("Invalid sandbox limits");
  let spent = 0,
    threshold = 38,
    step = 3;
  const rows = [];
  const seen = new Set<number>();
  const training = benchmark(0),
    validation = benchmark(17);
  for (let i = 0; i < count; i++) {
    const fee = 12 + 3 * (i % 4);
    if (spent + fee > budget || fee > limit) break;
    spent += fee;
    const previous = threshold;
    // Grow the search radius after success and refine it on rejection.
    const radius = step;
    const candidates = [threshold, threshold + step, threshold - step].filter(
      (t) => t >= 0 && t <= 100,
    );
    const candidate = candidates.sort(
      (a, b) => accuracy(b, training) - accuracy(a, training),
    )[0];
    if (accuracy(candidate, validation) > accuracy(previous, validation))
      threshold = candidate;
    step =
      threshold === previous
        ? Math.max(1, Math.floor(step / 2))
        : Math.min(6, step + 1);
    const amount = [
      1250, 895, 3200, 1640, 725, 1190, 1870, 2300, 950, 1020, 640, 2150,
    ][i % 12];
    const match = [92, 81, 96, 40, 95, 86, 53, 98, 89, 65, 92, 94][i % 12];
    const invoice = i % 11 === 6 ? i - 4 : i;
    const vendor = vendors[invoice % 4];
    const reason = seen.has(invoice)
      ? "Duplicate invoice"
      : amount > limit
        ? "Above payment cap"
        : match < threshold
          ? "Low match score"
          : spent + amount > budget
            ? "Insufficient funds"
            : "Policy passed";
    seen.add(invoice);
    const paid = reason === "Policy passed";
    if (paid) spent += amount;
    rows.push({
      id: i + 1,
      invoice,
      vendor,
      fee,
      amount,
      paid,
      reason,
      match,
      previous,
      radius,
      nextRadius: step,
      threshold,
      score: accuracy(threshold, validation),
      spent,
    });
  }
  return {
    rows,
    spent,
    threshold,
    score: accuracy(threshold, validation),
    policy,
  };
}
export type Run = ReturnType<typeof simulate>;
