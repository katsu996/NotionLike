"use client";

import { useRef, useEffect, useState, useMemo, type RefObject } from "react";
import { SLASH_COMMANDS, type SlashCommandItem } from "@/lib/types";

interface SlashMenuProps {
  editorRef: RefObject<HTMLTextAreaElement | null>;
  query: string;
  position: { top: number; left: number };
  onSelect: (item: SlashCommandItem) => void;
  onClose: () => void;
}

export function SlashMenu({ editorRef, query, position, onSelect, onClose }: SlashMenuProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLFieldSetElement>(null);

  const filtered = useMemo(
    () =>
      SLASH_COMMANDS.filter((cmd) => {
        const q = query.toLowerCase();
        if (!q) return true;
        return (
          cmd.label.toLowerCase().includes(q) ||
          cmd.description.toLowerCase().includes(q) ||
          cmd.keywords.some((k) => k.toLowerCase().includes(q))
        );
      }),
    [query],
  );

  useEffect(() => {
    // The editor retains focus while the user types a slash query. Listen only
    // to that editor or its own command group, not unrelated keyboard input.
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !(e.target instanceof Node)) return;
      const fromEditor = editorRef.current?.contains(e.target);
      const fromMenu = menuRef.current?.contains(e.target);
      if (!fromEditor && !fromMenu) return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (fromMenu) editorRef.current?.focus();
        onClose();
        return;
      }

      // Buttons in the command group keep their native Tab/Enter behavior.
      if (!fromEditor || filtered.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % filtered.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        onSelect(filtered[selectedIndex]);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [editorRef, filtered, selectedIndex, onSelect, onClose]);

  if (filtered.length === 0) {
    return (
      <div
        className="fixed z-50 w-72 rounded-lg border border-notion-border bg-notion-bg p-3 shadow-xl"
        style={{ top: position.top, left: position.left }}
      >
        <p className="text-sm text-notion-muted">一致するブロックがありません</p>
      </div>
    );
  }

  return (
    <fieldset
      ref={menuRef}
      className="fixed z-50 max-h-80 w-72 min-w-0 overflow-y-auto rounded-lg border border-notion-border bg-notion-bg py-1 shadow-xl notion-scroll"
      style={{ top: position.top, left: position.left }}
    >
      <legend className="sr-only">基本ブロック</legend>
      <div aria-hidden="true" className="px-3 py-1.5 text-xs text-notion-muted">
        基本ブロック
      </div>
      <output className="sr-only">候補: {filtered[selectedIndex].label}</output>
      {filtered.map((cmd, index) => (
        <button
          key={cmd.type}
          type="button"
          onMouseEnter={() => setSelectedIndex(index)}
          onClick={() => onSelect(cmd)}
          className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors ${
            index === selectedIndex ? "bg-notion-hover" : "hover:bg-notion-hover"
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-notion-border bg-notion-bg text-xs font-medium">
            {cmd.icon}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-medium text-notion-text">{cmd.label}</div>
            <div className="truncate text-xs text-notion-muted">{cmd.description}</div>
          </div>
        </button>
      ))}
    </fieldset>
  );
}
