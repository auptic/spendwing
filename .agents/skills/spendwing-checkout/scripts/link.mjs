import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "./link-order.mjs";

const cli = fileURLToPath(
  new URL("../node_modules/@stripe/link-cli/dist/cli.js", import.meta.url),
);
function link(...args) {
  // Don't relay payment credentials, contact information or verbose CLI errors.
  try {
    const stdout = execFileSync(
      process.execPath,
      [cli, ...args, "--format", "json"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 60000,
        maxBuffer: 4000000,
      },
    );
    const result = JSON.parse(stdout);
    return Array.isArray(result) &&
      result.length === 1 &&
      args[0] !== "payment-methods"
      ? result[0]
      : result;
  } catch (e) {
    const message = String(e.stdout) + String(e.stderr);
    if (e.code === "MODULE_NOT_FOUND" || message.includes("MODULE_NOT_FOUND"))
      throw Error("Run npm ci --ignore-scripts in spendwing-checkout first.");
    if (message.includes("NOT_AUTHENTICATED"))
      throw Error("Connect your Link account first.");
    throw Error(
      "Link did not confirm the operation. Check Link access, gateway eligibility and order status. Never repeat a submission.",
    );
  }
}
const args = process.argv.slice(2);
try {
  if (args[0] === "connect") {
    let status = link("auth", "status");
    if (!status.authenticated) {
      const device = status.pending
        ? status
        : link(
            "auth",
            "login",
            "--no-financial-insights",
            "--client-name",
            "Spendwing",
          );
      if (
        !/^https:\/\/app\.link\.com\//.test(device.verification_url) ||
        !device.phrase
      )
        throw Error("Could not verify the Link device URL.");
      console.log(
        JSON.stringify({
          verification_url: device.verification_url,
          phrase: device.phrase,
        }),
      );
      const deadline = Date.now() + 300000;
      do {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        status = link("auth", "status");
      } while (
        status.pending &&
        !status.authenticated &&
        Date.now() < deadline
      );
    }
    console.log(
      JSON.stringify({ authenticated: status.authenticated === true }),
    );
    if (!status.authenticated) process.exitCode = 1;
  } else if (args[0] === "status" && !args[1]) {
    const status = link("auth", "status");
    console.log(
      JSON.stringify({
        authenticated: status.authenticated === true,
        pending: status.pending === true,
      }),
    );
  } else if (args[0] === "check") {
    const result = await run(args, link);
    console.log(JSON.stringify(result));
    if (result.catalog !== "available") process.exitCode = 1;
  } else {
    const result = await run(
      args,
      link,
      join(homedir(), ".spendwing", "orders"),
    );
    console.log(JSON.stringify(result, null, 2));
  }
} catch (error) {
  console.error(
    error.code
      ? "Local command failed or checkout locked. Reconcile in Link before retrying."
      : error.message,
  );
  process.exitCode = 1;
}
