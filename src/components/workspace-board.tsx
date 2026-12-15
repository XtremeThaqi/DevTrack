"use client";

import { useState, type DragEvent } from "react";
import { CalendarDays, Search } from "lucide-react";
import { boardColumns, type BoardColumn } from "@/lib/mock-data";
import type { Task } from "@/state/project-records";
import { CardMenu } from "./card-menu";

// Tasks keep their due date as a timestamp; the board shows the day only.
export function formatDue(dueAt: string | null) {
  if (!dueAt) return null;
  const day = dueAt.slice(0, 10);
  const time = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(time)) return null;
  return {
    day,
    label: new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
  };
}

// After a move the card is drawn again in its new column; keep keyboard
// focus on its menu button there.
export function focusCardMenu(id: string) {
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(id)}"] .card-menu-button`)?.focus(),
  );
}

export function WorkspaceBoard({ tasks, onMove, onEdit, onDelete }: {
  tasks: Task[];
  onMove: (task: Task, column: BoardColumn) => Promise<void>;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  const [query, setQuery] = useState("");
  const [dropTarget, setDropTarget] = useState<BoardColumn | null>(null);
  const visible = tasks.filter((task) =>
    `${task.title} ${task.description}`.toLowerCase().includes(query.toLowerCase()),
  );
  const move = async (task: Task, column: BoardColumn) => {
    if (task.column_name === column) return;
    await onMove(task, column);
    focusCardMenu(task.id);
  };
  const drop = (event: DragEvent<HTMLElement>, column: BoardColumn) => {
    event.preventDefault();
    setDropTarget(null);
    const task = tasks.find((item) => item.id === event.dataTransfer.getData("text/plain"));
    if (task && task.column_name !== column) void onMove(task, column);
  };
  return (
    <>
      <div className="toolbar">
        <label className="sr-only" htmlFor="saved-board-search">Search tasks</label>
        <div className="relative">
          <Search size={15} className="muted absolute left-3 top-2.5" aria-hidden="true" />
          <input
            id="saved-board-search"
            className="input !pl-9"
            placeholder="Search tasks"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <nav className="mobile-column-jump" aria-label="Jump to board column">
        {boardColumns.map((column, index) => (
          <a className="btn" key={column} href={`#board-column-${index}`}>{column}</a>
        ))}
      </nav>
      {/* Focusable so keyboard users can scroll the columns sideways, even
          when the board has no cards to tab to. */}
      <div className="kanban-scroll" role="region" aria-label="Task board columns" tabIndex={0}>
        <div className="kanban">
          {boardColumns.map((column, index) => {
            const cards = visible.filter((task) => task.column_name === column);
            return (
              <section
                className={`kanban-column ${dropTarget === column ? "drop-target" : ""}`}
                key={column}
                id={`board-column-${index}`}
                aria-label={`${column}, ${cards.length} tasks`}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dropTarget !== column) setDropTarget(column);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
                }}
                onDrop={(event) => drop(event, column)}
              >
                <h2 className="kanban-heading">
                  {column}
                  <span>{cards.length}</span>
                </h2>
                {cards.map((task) => {
                  const due = formatDue(task.due_at);
                  return (
                    // Clicking anywhere on the card opens the editor; the
                    // title button does the same from the keyboard.
                    <article
                      key={task.id}
                      data-card-id={task.id}
                      className="kanban-card"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", task.id);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => setDropTarget(null)}
                      onClick={() => onEdit(task)}
                    >
                      <div className="kanban-card-top">
                        <h3>
                          <button type="button" className="card-open" onClick={(event) => { event.stopPropagation(); onEdit(task); }}>
                            {task.title}
                          </button>
                        </h3>
                        <CardMenu
                          title={task.title}
                          columns={boardColumns}
                          current={task.column_name}
                          onMove={(target) => void move(task, target as BoardColumn)}
                          onEdit={() => onEdit(task)}
                          onDelete={() => onDelete(task)}
                        />
                      </div>
                      {task.description && <p className="card-description">{task.description}</p>}
                      {due && (
                        <p className="card-due">
                          <CalendarDays size={12} aria-hidden="true" />
                          <span className="sr-only">Due </span>
                          <time dateTime={due.day}>{due.label}</time>
                        </p>
                      )}
                    </article>
                  );
                })}
                {!cards.length && <p className="kanban-empty">No tasks</p>}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
