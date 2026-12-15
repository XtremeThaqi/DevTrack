"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MoreHorizontal } from "lucide-react";

// The "⋯" menu on a board card, a milestone or a note: Move to… one of the
// other columns (board cards only), then Edit and Delete. A menu button: Enter, Space or
// ArrowDown opens it on the first item, ArrowUp on the last; arrows, Home and
// End move between items; Escape closes it and returns focus to the button;
// Tab closes it. It is placed with fixed positioning so the board's scroll
// area never clips it.
export function CardMenu({ title, columns, current, onMove, onEdit, onDelete }: {
  title: string;
  columns?: readonly string[];
  current?: string;
  onMove?: (column: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<"first" | "last">("first");
  const menuId = useId();
  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? []);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const show = (focus: "first" | "last") => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const width = 184;
      setPosition({
        top: Math.round(rect.bottom + 4),
        left: Math.round(Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))),
      });
    }
    focusOnOpen.current = focus;
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const list = items();
    (focusOnOpen.current === "last" ? list.at(-1) : list[0])?.focus();
    // The menu is placed from the button's position, so moving the page
    // closes it rather than leaving it behind.
    const dismiss = (event: Event) => {
      if (event.type === "mousedown" && (menuRef.current?.contains(event.target as Node) || triggerRef.current?.contains(event.target as Node))) return;
      close(false);
    };
    document.addEventListener("mousedown", dismiss);
    window.addEventListener("resize", dismiss);
    document.addEventListener("scroll", dismiss, true);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      window.removeEventListener("resize", dismiss);
      document.removeEventListener("scroll", dismiss, true);
    };
  }, [open, close]);

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      show(event.key === "ArrowUp" ? "last" : "first");
    }
  };
  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const go = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") go(index + 1);
    else if (event.key === "ArrowUp") go(index - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(list.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") close(false);
  };
  const choose = (action: () => void) => {
    close(true);
    action();
  };

  return (
    // Clicks here never reach the card, which opens the editor on click.
    <div className="card-menu" onClick={(event) => event.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-button card-menu-button"
        aria-label={`Actions for ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : show("first"))}
        onKeyDown={onTriggerKey}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Actions for ${title}`}
          className="card-menu-list"
          style={{ top: position.top, left: position.left }}
          onKeyDown={onMenuKey}
        >
          {columns && onMove && (
            <>
              <div role="group" aria-label="Move to">
                <span className="card-menu-label" aria-hidden="true">Move to…</span>
                {columns.filter((column) => column !== current).map((column) => (
                  <button key={column} type="button" role="menuitem" tabIndex={-1} onClick={() => choose(() => onMove(column))}>
                    {column}
                  </button>
                ))}
              </div>
              {(onEdit || onDelete) && <div role="separator" className="card-menu-separator" />}
            </>
          )}
          {onEdit && <button type="button" role="menuitem" tabIndex={-1} onClick={() => choose(onEdit)}>Edit</button>}
          {onDelete && <button type="button" role="menuitem" tabIndex={-1} className="card-menu-danger" onClick={() => choose(onDelete)}>Delete</button>}
        </div>
      )}
    </div>
  );
}
