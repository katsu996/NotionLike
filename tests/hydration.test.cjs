// Run with Playwright available and the static export served at BASE_URL.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

test("hydrate the welcome page before restoring and saving local data", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ timezoneId: "America/New_York" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = process.env.BASE_URL || "http://localhost:8080/NotionLike/";
  const key = "notion-clone-state";
  const response = await page.goto(url, { waitUntil: "networkidle" });
  assert.match(await response.text(), /ようこそ<\/textarea>/);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  const current = saved.pages[saved.currentPageId];
  current.title = "保存済みメモ";
  current.updatedAt = Date.UTC(2024, 0, 1);
  saved.theme = "dark";
  await page.addInitScript(
    ({ key, saved }) => {
      localStorage.setItem(key, JSON.stringify(saved));
      window.writes = [];
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key) window.writes.push(JSON.parse(value));
        set.call(this, name, value);
      };
    },
    { key, saved },
  );
  await page.reload({ waitUntil: "networkidle" });
  assert.deepEqual(errors, []);
  assert.equal(
    await page.getByRole("textbox", { name: "ページタイトル", exact: true }).inputValue(),
    current.title,
  );
  assert.equal(await page.locator("html.dark").count(), 1);
  const date = await page.evaluate((ms) => new Date(ms).toLocaleString("ja-JP"), current.updatedAt);
  assert.equal(await page.getByText(`最終更新: ${date}`).count(), 1);
  const writes = await page.evaluate(() => window.writes);
  assert.ok(writes.length > 0);
  for (const write of writes) assert.deepEqual(write, saved);
});
