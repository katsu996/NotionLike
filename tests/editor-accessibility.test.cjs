// Exercise keyboard commands, editor state synchronization, and explicit rename focus.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

async function openNewPage(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const url = process.env.BASE_URL || "http://localhost:8080/NotionLike/";
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByText("新規ページ", { exact: true }).click();
  await page.getByRole("textbox", { name: "ブロック 1", exact: true }).waitFor();
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem("notion-clone-state"));
    return state.pages[state.currentPageId].title === "無題";
  });
  return page;
}

test("slash commands support Escape and keyboard selection without losing editor focus", async (t) => {
  const page = await openNewPage(t);
  const editor = page.getByRole("textbox", { name: "ブロック 1", exact: true });
  const menu = page.getByRole("group", { name: "基本ブロック", exact: true });
  assert.equal(await editor.evaluate((el) => el.tagName), "TEXTAREA");

  await editor.pressSequentially("task/");
  await menu.waitFor();
  const bounds = await menu.boundingBox();
  const editorBounds = await editor.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(bounds && editorBounds && viewport);
  assert.ok(
    Math.abs(bounds.y - Math.min(editorBounds.y + editorBounds.height + 4, viewport.height - 320)) <
      2,
  );
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1);
  await editor.press("ArrowDown");
  await page.getByText("候補: 見出し 1", { exact: true }).waitFor({ state: "attached" });
  await editor.press("Escape");
  await menu.waitFor({ state: "detached" });
  assert.equal(await editor.inputValue(), "task/");
  assert.equal(await editor.evaluate((el) => document.activeElement === el), true);

  await editor.press("Backspace");
  await editor.pressSequentially("/");
  await menu.waitFor();
  await editor.press("ArrowDown");
  await page.getByText("候補: 見出し 1", { exact: true }).waitFor({ state: "attached" });
  await editor.press("Enter");
  await menu.waitFor({ state: "detached" });
  await page.waitForSelector("[data-block-editor]:focus");
  await page.keyboard.type("!");
  await page.getByRole("textbox", { name: "ページタイトル", exact: true }).focus();
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem("notion-clone-state"));
    const block = state.pages[state.currentPageId].blocks[0];
    return block.type === "heading1" && block.content === "task!";
  });
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await editor.inputValue(), "task!");
});

test("importing updated content for the same block refreshes the editable element", async (t) => {
  const page = await openNewPage(t);
  const editor = page.getByRole("textbox", { name: "ブロック 1", exact: true });
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem("notion-clone-state")));
  const block = state.pages[state.currentPageId].blocks[0];
  block.content = "復元されたテキスト";
  await page.locator('input[type="file"]').setInputFiles({
    name: "test-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.waitForFunction(
    (text) => document.querySelector("[data-block-editor]").value === text,
    block.content,
  );
  assert.equal(await editor.inputValue(), block.content);
});

test("opening Rename explicitly focuses the name field and persists the new title", async (t) => {
  const page = await openNewPage(t);
  assert.equal(await page.getByRole("textbox", { name: "ページ名", exact: true }).count(), 0);
  await page.getByRole("button", { name: "ページメニュー", exact: true }).last().click();
  await page.getByRole("button", { name: "名前を変更", exact: true }).click();
  const rename = page.getByRole("textbox", { name: "ページ名", exact: true });
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "ページ名",
  );
  await rename.fill("名前変更テスト");
  await rename.press("Enter");
  await rename.waitFor({ state: "detached" });
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem("notion-clone-state"));
    return state.pages[state.currentPageId].title === "名前変更テスト";
  });
  assert.equal(
    await page.getByRole("textbox", { name: "ページタイトル", exact: true }).inputValue(),
    "名前変更テスト",
  );
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(
    await page.getByRole("textbox", { name: "ページタイトル", exact: true }).inputValue(),
    "名前変更テスト",
  );
});

test("Enter, caret focus and Backspace retain both blocks when adding and merging", async (t) => {
  const page = await openNewPage(t);
  const first = page.getByRole("textbox", { name: "ブロック 1", exact: true });
  await first.pressSequentially("first");
  await first.press("Enter");
  const second = page.getByRole("textbox", { name: "ブロック 2", exact: true });
  await second.waitFor();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "ブロック 2",
  );
  assert.equal(await first.inputValue(), "first");
  assert.equal(await second.evaluate((el) => el.selectionStart), 0);
  await second.pressSequentially("second");
  await page.getByRole("textbox", { name: "ページタイトル", exact: true }).focus();
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem("notion-clone-state"));
    const blocks = state.pages[state.currentPageId].blocks;
    return blocks.length === 2 && blocks[0].content === "first" && blocks[1].content === "second";
  });
  await second.focus();
  await second.press("Home");
  await second.press("Backspace");
  await second.waitFor({ state: "detached" });
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "ブロック 1",
  );
  assert.equal(await first.inputValue(), "firstsecond");
  assert.equal(await first.evaluate((el) => el.selectionStart), 11);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await first.inputValue(), "firstsecond");
});

test("native multiline editing preserves plain-text clipboard, undo and responsive height", async (t) => {
  const page = await openNewPage(t);
  const editor = page.getByRole("textbox", { name: "ブロック 1", exact: true });
  const title = page.getByRole("textbox", { name: "ページタイトル", exact: true });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await editor.pressSequentially("first");
  const singleLineHeight = await editor.evaluate((el) => el.clientHeight);
  await editor.press("Shift+Enter");
  await editor.pressSequentially("second");
  assert.equal(await editor.inputValue(), "first\nsecond");
  assert.ok((await editor.evaluate((el) => el.clientHeight)) > singleLineHeight);
  assert.ok(await editor.evaluate((el) => el.scrollHeight <= el.clientHeight + 1));

  const clip = " " + "rich text ".repeat(12).trimEnd() + "\ntext";
  await page.evaluate(async (text) => {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": new Blob([text], { type: "text/plain" }),
        "text/html": new Blob(["<strong>" + text.replace("\n", "</strong><br><i>") + "</i>"], {
          type: "text/html",
        }),
      }),
    ]);
  }, clip);
  await editor.press("Control+V");
  await page.waitForFunction(
    (text) => document.querySelector("[data-block-editor]").value === text,
    "first\nsecond" + clip,
  );
  await editor.press("Control+Z");
  await page.waitForFunction(
    () => document.querySelector("[data-block-editor]").value === "first\nsecond",
  );
  await editor.press("Control+V");
  await page.waitForFunction(
    (text) => document.querySelector("[data-block-editor]").value === text,
    "first\nsecond" + clip,
  );
  // Narrow layout should wrap and grow without clipping the text.
  const wideHeight = await editor.evaluate((el) => el.clientHeight);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction((height) => {
    const input = document.querySelector("[data-block-editor]");
    return input.clientHeight > height && input.scrollHeight <= input.clientHeight + 1;
  }, wideHeight);
  await title.focus();
  await page.waitForFunction((text) => {
    const state = JSON.parse(localStorage.getItem("notion-clone-state"));
    return state.pages[state.currentPageId].blocks[0].content === text;
  }, "first\nsecond" + clip);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await editor.inputValue(), "first\nsecond" + clip);
});

test("numbered list markers stay outside their text fields and code Enter inserts a newline", async (t) => {
  const page = await openNewPage(t);
  const menu = page.getByRole("group", { name: "基本ブロック", exact: true });
  const first = page.getByRole("textbox", { name: "ブロック 1", exact: true });
  await first.pressSequentially("one/numbered");
  await menu.waitFor();
  await first.press("Enter");
  await menu.waitFor({ state: "detached" });
  await page.waitForSelector("[data-block-editor]:focus");
  assert.equal(await first.inputValue(), "one");
  await first.press("Enter");
  const second = page.getByRole("textbox", { name: "ブロック 2", exact: true });
  await second.waitFor();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "ブロック 2",
  );
  await second.pressSequentially("two/numbered");
  await menu.waitFor();
  await second.press("Enter");
  await menu.waitFor({ state: "detached" });
  await page.waitForSelector("[data-block-editor]:focus");
  assert.equal(await second.inputValue(), "two");

  for (const [number, input] of [
    [1, first],
    [2, second],
  ]) {
    const marker = await page.getByText(`${number}.`, { exact: true }).boundingBox();
    const field = await input.boundingBox();
    assert.ok(marker && field && marker.x + marker.width <= field.x);
  }

  await second.press("Enter");
  const code = page.getByRole("textbox", { name: "ブロック 3", exact: true });
  await code.waitFor();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "ブロック 3",
  );
  await code.pressSequentially("let x = 1;/code");
  await menu.waitFor();
  await code.press("Enter");
  await menu.waitFor({ state: "detached" });
  await page.waitForSelector("[data-block-editor]:focus");
  await code.press("Enter");
  await code.pressSequentially("return x;");
  assert.equal(await code.inputValue(), "let x = 1;\nreturn x;");
  assert.equal(await page.locator("[data-block-editor]").count(), 3);
  await page.getByRole("textbox", { name: "ページタイトル", exact: true }).focus();
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem("notion-clone-state"));
    const blocks = state.pages[state.currentPageId].blocks;
    return (
      blocks.length === 3 &&
      blocks[0].type === "numbered_list" &&
      blocks[1].type === "numbered_list" &&
      blocks[2].type === "code" &&
      blocks[2].content === "let x = 1;\nreturn x;"
    );
  });
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await code.inputValue(), "let x = 1;\nreturn x;");
});
