import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import path from "path";
export default defineConfig(({ command }) => {
  const upload =
    command === "build" &&
    process.env.CI === "true" &&
    process.env.SPENDWING_UPLOAD_MAPS === "true";
  const authToken = process.env.SENTRY_AUTH_TOKEN;
  const name = process.env.VITE_SENTRY_RELEASE;
  if (upload && (!authToken || !name))
    throw Error(
      "Private release build requires a Sentry upload credential and release ID",
    );
  return {
    build: { sourcemap: upload ? "hidden" : false },
    plugins: [
      react(),
      tailwindcss(),
      ...(upload
        ? [
            sentryVitePlugin({
              org: "spendwing",
              project: "spendwing",
              authToken,
              release: { name },
              telemetry: false,
              sourcemaps: { delete: true },
            }),
          ]
        : []),
    ],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  };
});
