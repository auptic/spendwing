import { env } from "./_generated/server";
import type { AuthConfig } from "convex/server";
const clientId = env.WORKOS_CLIENT_ID;
if (!clientId) throw Error("Configure WorkOS before deploying Spendwing");
const jwks = "https://api.workos.com/sso/jwks/" + clientId;
export default {
  providers: [
    {
      type: "customJwt",
      issuer: "https://api.workos.com/",
      jwks,
      algorithm: "RS256",
      applicationID: clientId,
    },
    {
      type: "customJwt",
      issuer: "https://api.workos.com/user_management/" + clientId,
      jwks,
      algorithm: "RS256",
    },
  ],
} satisfies AuthConfig;
