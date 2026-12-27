import { chromium } from "playwright";
import assert from "node:assert/strict";
import { simulate } from "../convex/engine.ts";
import { summary } from "../src/stress.ts";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(6000);
    const events = [];
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === "http://127.0.0.1:5194") return route.continue();
      if (url.port === "5195") {
        events.push(route.request().postData() || "");
        return route.fulfill({
          status: 200,
          body: "{}",
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      }
      return route.abort();
    });
    await page.goto("http://127.0.0.1:5194/lab?request=private-marker");
    await page.getByText("Run cycle", { exact: true }).click();
    await page.getByRole("button", { name: "Integrations" }).click();
    await page.getByText("Decision briefing", { exact: true }).waitFor();
    const shift = page.getByRole("slider", { name: "Score shift" });
    const trial = page.getByRole("slider", { name: "Trial threshold" });
    await shift.press("End");
    await trial.press("Home");
    assert.equal(
      await page
        .locator(".drift tbody tr")
        .last()
        .locator("td")
        .last()
        .innerText(),
      "0",
    );
    await page.getByText("Reset preview").click();
    assert.equal(await shift.inputValue(), "10");
    assert.equal(await trial.inputValue(), String(simulate(6).threshold));
    await page.getByText("Walk through held invoices").click();
    await page.getByText("Above payment cap", { exact: true }).waitFor();
    await page.getByText("Next hold", { exact: true }).click();
    await page.getByText("Low match score", { exact: true }).waitFor();
    await page.getByText(/Independent review/).click();
    for (const label of [
      "Match",
      "Mismatch",
      "Mismatch",
      "Match",
      "Match",
      "Mismatch",
    ])
      await page.getByRole("button", { name: label, exact: true }).click();
    await page.getByText(/6\/6 correct/).waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Confirm paid narration" })
        .count(),
      0,
    );
    const upload = (stats) =>
      page.locator("input[type=file]").setInputFiles({
        name: "challenge.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            version: 1,
            policy: simulate(6).policy,
            model: "kimi-k3",
            stats,
            cases: [32, 38, 40, 42, 70, 80].map((match) => ({
              match,
              verified: match >= 70,
            })),
          }),
        ),
      });
    await upload(summary(simulate(2)));
    await page.getByRole("alert").waitFor();
    await upload(summary(simulate(6)));
    await page.getByText(/Agreement with model/).waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.waitForTimeout(5500);
    assert(!events.join("").includes("private-marker"));
    assert(events.join("").includes("spendwing.actions"));
    console.log(width, "report readback and telemetry passed");
    await page.close();
  }
} finally {
  await browser.close();
}
