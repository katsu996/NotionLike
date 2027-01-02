const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

test("static export retains theme tokens, responsive layout and slash menu styles", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(process.env.BASE_URL || "http://localhost:8080/NotionLike/", {
    waitUntil: "networkidle",
  });
  const sidebar = page.locator("aside");
  const title = page.getByRole("textbox", { name: "ページタイトル", exact: true });
  assert.equal(await sidebar.evaluate((el) => getComputedStyle(el).width), "260px");
  assert.equal(
    await sidebar.evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(247, 246, 243)",
  );
  assert.equal(await title.evaluate((el) => getComputedStyle(el).fontSize), "40px");
  await page.getByRole("button", { name: "テーマ切替" }).click();
  assert.equal(
    await sidebar.evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(32, 32, 32)",
  );
  await page.getByText("新規ページ", { exact: true }).click();
  const editor = page.getByRole("textbox", { name: "ブロック 1", exact: true });
  await editor.pressSequentially("/");
  const menu = page.getByRole("group", { name: "基本ブロック", exact: true });
  await menu.waitFor();
  assert.equal(await menu.evaluate((el) => getComputedStyle(el).position), "fixed");
  assert.equal(await menu.evaluate((el) => getComputedStyle(el).width), "288px");
  assert.notEqual(await menu.evaluate((el) => getComputedStyle(el).boxShadow), "none");
  await editor.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  const header = page.locator("header");
  assert.equal(await header.evaluate((el) => getComputedStyle(el).display), "flex");
  const close = page.getByLabel("サイドバーを閉じる", { exact: true });
  await close.click({ position: { x: 350, y: 100 } });
  await page.waitForFunction(
    () => document.querySelector("aside").getBoundingClientRect().right <= 1,
  );
  await page.getByRole("button", { name: "メニューを開く" }).click();
  await page.waitForFunction(
    () => Math.abs(document.querySelector("aside").getBoundingClientRect().left) < 1,
  );
  assert.equal(await sidebar.evaluate((el) => getComputedStyle(el).position), "fixed");
});
