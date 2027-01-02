"use client";

import { useRef, useEffect, useCallback, useState, type KeyboardEvent } from "react";
import { useApp } from "@/context/AppContext";
import { createBlock, type Block, type BlockType, type SlashCommandItem } from "@/lib/types";
import { SlashMenu } from "./SlashMenu";

interface BlockItemProps {
  block: Block;
  index: number;
  pageId: string;
  listNumber?: number;
  onFocusNext: (index: number) => void;
  onFocusPrev: (index: number) => void;
}

function getPlaceholder(type: BlockType): string {
  switch (type) {
    case "heading1":
      return "見出し 1";
    case "heading2":
      return "見出し 2";
    case "heading3":
      return "見出し 3";
    case "bulleted_list":
    case "numbered_list":
      return "リスト";
    case "todo":
      return "To-do";
    case "quote":
      return "空の引用";
    case "code":
      return "コードを入力";
    case "callout":
      return "コールアウトのテキスト";
    default:
      return "「/」でコマンド";
  }
}

function getBlockClassName(type: BlockType): string {
  const base =
    "block min-w-0 w-full resize-none overflow-hidden outline-hidden bg-transparent text-notion-text leading-relaxed wrap-break-word placeholder:text-notion-muted";
  switch (type) {
    case "heading1":
      return `${base} text-[2em] font-bold leading-tight mt-4 mb-1`;
    case "heading2":
      return `${base} text-[1.5em] font-semibold leading-snug mt-3 mb-0.5`;
    case "heading3":
      return `${base} text-[1.25em] font-semibold leading-snug mt-2 mb-0.5`;
    case "quote":
      return `${base} italic pl-4 border-l-[3px] border-notion-quote-border`;
    case "code":
      return `${base} font-mono text-sm bg-notion-code-bg rounded-sm px-3 py-2 my-1 whitespace-pre-wrap`;
    default:
      return `${base} text-base min-h-[1.5em] py-[3px]`;
  }
}

function resizeInput(input: HTMLTextAreaElement) {
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
}

export function BlockItem({
  block,
  index,
  pageId,
  listNumber,
  onFocusNext,
  onFocusPrev,
}: BlockItemProps) {
  const { updateBlock, updateBlocks, deleteBlock, changeBlockType, state } = useApp();
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const [slashMenu, setSlashMenu] = useState<{
    query: string;
    position: { top: number; left: number };
  } | null>(null);

  const page = state.pages[pageId];
  const blocks = page?.blocks ?? [];

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (el.value !== block.content) {
      el.value = block.content;
    }
    resizeInput(el);
  }, [block.content, block.id, block.type]);

  // Native textareas need to resize when responsive layout changes their width.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth;
        resizeInput(el);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [block.id, block.type]);

  const saveContent = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    const text = el.value;
    if (text !== block.content) {
      updateBlock(pageId, block.id, { content: text });
    }
  }, [block.content, block.id, pageId, updateBlock]);

  const handleSlashSelect = useCallback(
    (item: SlashCommandItem) => {
      const el = contentRef.current;
      if (!el) return;
      const text = el.value;
      const slashIndex = text.lastIndexOf("/");
      const newContent = slashIndex >= 0 ? text.slice(0, slashIndex) : text;
      el.value = newContent;
      resizeInput(el);
      changeBlockType(pageId, block.id, item.type, newContent);
      setSlashMenu(null);
      // List and callout blocks replace the editable element on render.
      requestAnimationFrame(() => {
        const editor = contentRef.current;
        if (!editor) return;
        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
        resizeInput(editor);
      });
    },
    [block.id, changeBlockType, pageId],
  );

  const handleInput = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    resizeInput(el);
    const text = el.value;

    const slashMatch = text.match(/\/([^/\n]*)$/);
    if (slashMatch && block.type === "paragraph") {
      const rect = el.getBoundingClientRect();
      setSlashMenu({
        query: slashMatch[1],
        position: {
          top: Math.min(rect.bottom + 4, window.innerHeight - 320),
          left: Math.min(rect.left, window.innerWidth - 300),
        },
      });
    } else {
      setSlashMenu(null);
    }
  }, [block.type]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = contentRef.current;
    if (!el || e.nativeEvent.isComposing) return;

    if (slashMenu && (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "Enter")) {
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      if (block.type === "code") return;
      e.preventDefault();
      // Save the active text and insert the new block in one state update.
      const next = blocks.map((item) =>
        item.id === block.id ? { ...item, content: el.value } : item,
      );
      next.splice(index + 1, 0, createBlock());
      updateBlocks(pageId, next);
      setSlashMenu(null);
      setTimeout(() => onFocusNext(index), 0);
      return;
    }

    if (e.key === "Backspace") {
      const text = el.value;
      const atStart = el.selectionStart === 0 && el.selectionEnd === 0;

      if (text === "") {
        e.preventDefault();
        if (blocks.length > 1) {
          deleteBlock(pageId, block.id);
          onFocusPrev(index);
        }
        return;
      }

      if (atStart && index > 0) {
        e.preventDefault();
        const prevBlock = blocks[index - 1];
        if (prevBlock.type === "divider") return;
        const merged = prevBlock.content + text;
        // Merge and remove together so the second action cannot overwrite the first.
        updateBlocks(
          pageId,
          blocks
            .filter((item) => item.id !== block.id)
            .map((item) => (item.id === prevBlock.id ? { ...item, content: merged } : item)),
        );
        onFocusPrev(index);
      }
    }

    if (e.key === "ArrowUp" && index > 0) {
      if (el.selectionStart === 0 && el.selectionEnd === 0) {
        e.preventDefault();
        onFocusPrev(index);
      }
    }

    if (e.key === "ArrowDown" && index < blocks.length - 1) {
      e.preventDefault();
      onFocusNext(index);
    }
  };

  if (block.type === "divider") {
    return (
      <div className="block-wrapper group relative py-2 pl-0">
        <div className="block-handle absolute -left-7 top-1/2 flex -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100 max-md:hidden">
          <span className="cursor-grab select-none text-sm text-notion-muted">⠿</span>
        </div>
        <hr className="border-0 border-t border-notion-border" />
      </div>
    );
  }

  const renderMarker = () => {
    switch (block.type) {
      case "bulleted_list":
        return <span className="mt-[9px] shrink-0 select-none text-notion-text">•</span>;
      case "numbered_list":
        return (
          <span className="mt-[7px] w-6 shrink-0 select-none text-right text-notion-muted">
            {listNumber}.
          </span>
        );
      case "todo":
        return (
          <button
            type="button"
            onClick={() => updateBlock(pageId, block.id, { checked: !block.checked })}
            className={`mt-[7px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-sm border transition-colors ${
              block.checked
                ? "border-notion-accent bg-notion-accent text-white"
                : "border-notion-muted hover:border-notion-accent"
            }`}
            aria-label={block.checked ? "未完了にする" : "完了にする"}
          >
            {block.checked && (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path
                  d="M2 6l3 3 5-5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        );
      default:
        return null;
    }
  };

  const isListLike =
    block.type === "bulleted_list" || block.type === "numbered_list" || block.type === "todo";

  // A native textarea supplies plain-text pasting, undo, keyboard selection, and
  // a multiline textbox without emulating native editing via ARIA or execCommand.
  const contentEl = (
    <textarea
      ref={contentRef}
      data-block-editor
      aria-label={`ブロック ${index + 1}`}
      defaultValue={block.content}
      placeholder={getPlaceholder(block.type)}
      rows={1}
      className={`${getBlockClassName(block.type)} ${
        block.type === "todo" && block.checked ? "text-notion-muted line-through" : ""
      }`}
      onInput={handleInput}
      onBlur={saveContent}
      onKeyDown={handleKeyDown}
    />
  );

  return (
    <>
      <div
        className={`block-wrapper group relative pl-0 ${
          block.type === "callout" ? "my-1 rounded-md bg-[var(--notion-callout-bg)] px-3 py-2" : ""
        }`}
      >
        <div className="block-handle absolute -left-7 top-1 flex opacity-0 transition-opacity group-hover:opacity-100 max-md:hidden">
          <span className="cursor-grab select-none text-sm text-notion-muted">⠿</span>
        </div>

        {block.type === "callout" ? (
          <div className="flex gap-2">
            <button
              type="button"
              className="shrink-0 text-xl leading-none"
              onClick={() => {
                const icons = ["💡", "⚠️", "📌", "✅", "❗", "💬"];
                const idx = icons.indexOf(block.icon ?? "💡");
                updateBlock(pageId, block.id, {
                  icon: icons[(idx + 1) % icons.length],
                });
              }}
            >
              {block.icon ?? "💡"}
            </button>
            {contentEl}
          </div>
        ) : isListLike ? (
          <div className="flex gap-2">
            {renderMarker()}
            {contentEl}
          </div>
        ) : (
          contentEl
        )}
      </div>

      {slashMenu && (
        <SlashMenu
          key={slashMenu.query}
          editorRef={contentRef}
          query={slashMenu.query}
          position={slashMenu.position}
          onSelect={handleSlashSelect}
          onClose={() => setSlashMenu(null)}
        />
      )}
    </>
  );
}
