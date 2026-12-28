import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const origin = process.env.SPENDWING_TEST_ORIGIN ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 870 } });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).hostname === "127.0.0.1"
        ? route.continue()
        : route.abort(),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(4000);
    const text = (s) => page.getByText(s, { exact: true });
    const click = (s) => text(s).first().click();
    const verify = async () => {
      await click("Continue");
      const input = page.getByLabel("Enter the six-digit code");
      await input.fill("000000");
      await click("Verify");
      await page.getByRole("alert").waitFor();
      await click("New code");
      await input.fill(await page.locator(".code").innerText());
      await click("Verify");
    };
    await page.goto(origin);
    await text("Open wallet").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "/private/tmp/wing" + width + ".png" });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await click("Open wallet");
    await verify();
    await page.getByRole("button", { name: /Add Mastercard/ }).click();
    await page.getByRole("button", { name: /Add Work/ }).click();
    await click("Save and continue");
    await click("Paper & Pine · $18.00");
    await text("Pay $18.00").waitFor();
    await page.screenshot({ path: "/private/tmp/order" + width + ".png" });
    await click("Pay $18.00");
    await text("Payment successful").waitFor();
    await text("Read aloud on device").first().waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.reload();
    await text("Payment successful").waitFor();
    await click("Try another store");
    await page.locator(".details").getByText("Mastercard •••• 4444").waitFor();
    await text("Work · 8 Demo Way, Seattle, WA 98101").waitFor();
    await click("Pay $16.00");
    await click("Wallet");
    await page.locator(".card-value").filter({ hasText: "$66.00" }).waitFor();
    await page.getByRole("button", { name: "Agent payments" }).click();
    const panel = page.locator("dialog.wallet-view");
    assert.ok(await panel.evaluate((el) => el.scrollWidth === el.clientWidth));
    if (width === 390) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(
        await panel
          .locator(".pay-step")
          .evaluate((el) => getComputedStyle(el).animationName),
        "none",
      );
    }
    await click("$8");
    assert.ok(await text("Approve $8.00 budget").isDisabled());
    await click("$24");
    await text("Up to 2 tasks at $12.00 each").waitFor();
    await click("Approve $24.00 budget");
    if (width === 390) await click("Run 2 tasks for $24.00");
    else {
      await click("Run agent task");
      await text("Daytona · $12.00 left").waitFor();
      await click("Run agent task");
    }
    await text("Daytona · $0.00 left").waitFor();
    assert.ok(await text("Run agent task").isDisabled());
    await click("Cancel budget");
    await click("One-time");
    await click("Hedra · $36.00");
    await text("Above your agent purchase limit").waitFor();
    assert.ok(await text("Approve $36.00").isDisabled());
    await click("Decline request");
    await text("Request declined").waitFor();
    const req = JSON.parse(
      execFileSync(process.execPath, [
        ".agents/skills/spendwing-checkout/scripts/checkout.mjs",
        "search",
      ]),
    );
    await page.goto(origin + "/" + new URL(req.url).hash);
    await click("Approve $8.00");
    await text("Payment successful").waitFor();
    await click("Wallet");
    await page.locator(".card-value").filter({ hasText: "$34.00" }).waitFor();
    await click("Sign out · alex@example.test");
    await verify();
    await page.locator(".card-value").filter({ hasText: "$34.00" }).waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
