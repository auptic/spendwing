import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { ConvexReactClient, useConvexAuth } from "convex/react";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import "./index.css";
import App, { Synced } from "./App";
import Home from "./Home";
import * as Sentry from "@sentry/react";
import { options } from "./monitor";
import { Access } from "./access";

if (import.meta.env.VITE_SENTRY_DSN)
  Sentry.init(options(import.meta.env.VITE_SENTRY_DSN));
const clientId = import.meta.env.VITE_WORKOS_CLIENT_ID;
const url = import.meta.env.VITE_CONVEX_URL;
const convex = url && clientId ? new ConvexReactClient(url) : null;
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
export function Connected() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signIn, signOut, user } = useAuth();
  const [error, warn] = useState(false);
  const login = () => {
    sessionStorage.setItem(target, location.pathname + location.hash);
    void signIn().catch(() => warn(true));
  };
  const logout = () => signOut({ returnTo: location.origin });
  if (isLoading) return <main className="wrap">Checking your session…</main>;
  const lab = isLab();
  return (
    <Access.Provider
      key={user?.id ?? "guest"}
      value={{ signedIn: isAuthenticated, login, logout }}
    >
      {error && <p role="alert">Sign-in could not start. Please try again.</p>}
      {user && !isAuthenticated && (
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
              {isAuthenticated ? "Sign out" : "Sign in"}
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
      {convex ? (
        <AuthKitProvider
          clientId={clientId}
          devMode={import.meta.env.DEV}
          redirectUri={location.origin + "/callback"}
          onRedirectCallback={returned}
        >
          <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
            <Connected />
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
