import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.interval(
  "Spendwing synthetic invoice and pending jobs",
  { minutes: 5 },
  internal.telemetry.heartbeat,
  {},
);
export default crons;
