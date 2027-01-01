// Run with Playwright available and the static export served at BASE_URL.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

test("selecting To-do preserves the block, text and checked state across reloads", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const url = process.env.BASE_URL || "http://localhost:8080/NotionLike/";
  await page.goto(url, { waitUntil: "networkidle" });
  const savedBlock = () =>
    page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("notion-clone-state"));
      return state.pages[state.currentPageId].blocks[0];
    });

  for (const command of ["/", "/todo"]) {
    await page.getByText("新規ページ", { exact: true }).click();
    const { id } = await savedBlock();
    const editor = page.getByRole("textbox", { name: "ブロック 1", exact: true });
    await editor.pressSequentially(`task${command}`);
    await page.getByText("To-do", { exact: true }).click();
    assert.deepEqual(await savedBlock(), { id, type: "todo", content: "task", checked: false });
    await page.waitForSelector("[data-block-editor]:focus");
    await page.keyboard.type("!");
    await page.getByRole("button", { name: "完了にする", exact: true }).click();
    await page.reload({ waitUntil: "networkidle" });
    assert.deepEqual(await savedBlock(), { id, type: "todo", content: "task!", checked: true });
    assert.equal(await editor.inputValue(), "task!");
    assert.equal(await page.getByRole("button", { name: "未完了にする" }).count(), 1);
    assert.equal(
      await editor.evaluate((el) => getComputedStyle(el).textDecorationLine),
      "line-through",
    );
  }
});
