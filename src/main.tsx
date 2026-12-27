import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { ConvexReactClient, useConvexAuth } from "convex/react";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import { ConvexAuthProvider, useAuthActions } from "@convex-dev/auth/react";
import {
  useOauth,
  useSignInWithGithub,
} from "@convex-dev/auth/methods/github/react";
import { api } from "../convex/_generated/api";
import "./index.css";
import App, { Synced } from "./App";
import Home from "./Home";
import * as Sentry from "@sentry/react";
import { options } from "./monitor";
import { Access } from "./access";

if (import.meta.env.VITE_SENTRY_DSN)
  Sentry.init(options(import.meta.env.VITE_SENTRY_DSN));
const clientId = import.meta.env.DEV
  ? import.meta.env.VITE_WORKOS_CLIENT_ID
  : undefined;
const url = import.meta.env.VITE_CONVEX_URL;
const convex = url ? new ConvexReactClient(url) : null;
const isLab = () =>
  location.pathname.replace(/\/$/, "") === import.meta.env.BASE_URL + "lab";
const target = "spendwing-return";
function returned() {
  if (location.pathname !== "/callback") return;
  const path = sessionStorage.getItem(target) ?? "/";
  sessionStorage.removeItem(target);
  history.replaceState(
    null,
    "",
    /^\/(lab|#(wallet|agents|checkout\/[a-z]+\/[a-f0-9-]{36}))?$/.test(path)
      ? path
      : "/",
  );
}
function LegacyDev() {
  const { signIn, signOut, user } = useAuth();
  const [error, warn] = useState(false);
  const login = () => {
    sessionStorage.setItem(target, location.pathname + location.hash);
    void signIn().catch(() => warn(true));
  };
  const logout = () => signOut({ returnTo: location.origin });
  return (
    <Connected
      login={() => void login()}
      logout={logout}
      error={error}
      legacyId={user?.id}
    />
  );
}
function GithubSession() {
  const { signOut } = useAuthActions();
  const { signIn } = useSignInWithGithub(api.auth);
  const { flowError } = useOauth();
  const [error, warn] = useState(false);
  const login = async () => {
    warn(false);
    const result = await signIn({
      redirectTo: location.origin + location.pathname + location.hash,
    });
    if (result.status !== "redirect") warn(true);
  };
  return (
    <Connected
      login={() => void login().catch(() => warn(true))}
      logout={() => void signOut()}
      error={error || !!flowError}
    />
  );
}
export function Connected({
  login,
  logout,
  error,
  legacyId,
}: {
  login: () => void;
  logout: () => void;
  error: boolean;
  legacyId?: string;
}) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (isLoading) return <main className="wrap">Checking your session…</main>;
  const lab = isLab();
  return (
    <Access.Provider
      key={isAuthenticated ? (legacyId ?? "cloud") : "guest"}
      value={{ signedIn: isAuthenticated, login, logout }}
    >
      {error && <p role="alert">Sign-in did not finish. Please try again.</p>}
      {legacyId && !isAuthenticated && (
        <p role="alert">
          Cloud session unavailable. <button onClick={logout}>Sign out</button>
        </p>
      )}
      {lab ? (
        <>
          <div className="wrap access">
            <span>
              {isAuthenticated
                ? "Synced to your Spendwing account"
                : "Local demo · Sign in for a separate synced workspace"}
            </span>
            <button onClick={isAuthenticated ? logout : login}>
              {isAuthenticated
                ? "Sign out"
                : clientId
                  ? "Sign in"
                  : "Sign in with GitHub"}
            </button>
          </div>
          {isAuthenticated ? <Synced /> : <App />}
        </>
      ) : (
        <Home />
      )}
    </Access.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Sentry.ErrorBoundary
      fallback={<p>Unable to display the app. Reload to try again.</p>}
    >
      {convex && !clientId ? (
        <ConvexAuthProvider
          client={convex}
          api={{
            refreshSession: api.auth.refreshSession,
            signOut: api.auth.signOut,
            isAuthenticated: api.auth.isAuthenticated,
          }}
        >
          <GithubSession />
        </ConvexAuthProvider>
      ) : convex && clientId ? (
        <AuthKitProvider
          clientId={clientId}
          devMode={import.meta.env.DEV}
          redirectUri={location.origin + "/callback"}
          onRedirectCallback={returned}
        >
          <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
            <LegacyDev />
          </ConvexProviderWithAuthKit>
        </AuthKitProvider>
      ) : isLab() ? (
        <App />
      ) : (
        <Home />
      )}
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
