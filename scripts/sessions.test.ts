import { test, expect } from "vitest";
import { convexTest } from "convex-test";
import { registerCore } from "@convex-dev/auth/test";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
test("an absent or revoked session cannot read cloud state", async () => {
  const backend = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  registerCore(backend);
  const stale = backend.withIdentity({
    subject: "expired",
    tokenIdentifier: "claimed-user",
  });
  for (const client of [backend, stale]) {
    await expect(client.query(api.myFunctions.wallet, {})).rejects.toThrow(
      /Sign in required/,
    );
    await expect(
      client.mutation(api.myFunctions.update, { revision: 0 }),
    ).rejects.toThrow(/Sign in required/);
  }
});
