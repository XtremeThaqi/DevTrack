"use client";

import { useRef, useState } from "react";
import { GripVertical, RotateCcw, Search } from "lucide-react";
import { boardColumns, seedBoard, type BoardColumn, type BoardItem } from "@/lib/mock-data";
import { EvidenceTag, PageHeading } from "./ui";

export function TaskBoard() {
  const [items, setItems] = useState<BoardItem[]>(seedBoard);
  const [query, setQuery] = useState("");
  const [changed, setChanged] = useState(false);
  const dragId = useRef<string | null>(null);
  const move = (id: string, column: BoardColumn) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, column } : item));
    setChanged(true);
  };
  const visible = items.filter((item) => `${item.title} ${item.detail} ${item.evidence}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <PageHeading eyebrow="Sofra / Task Board" title="Task board" description="A small evidence-based board. Column moves affect this session only." action={<button className="btn" disabled={!changed} onClick={() => { setItems(seedBoard); setChanged(false); }}><RotateCcw size={14} /> Reset board</button>} />
    <div className="callout mb-4"><GripVertical size={16} /><p>Move cards by dragging or with their column selector. This is a local demonstration of board behavior; it does not change implementation, verification, review, or merge evidence. Reloading resets positions.</p></div>
    <div className="toolbar"><label className="sr-only" htmlFor="board-search">Search cards</label><div className="relative"><Search size={15} className="muted absolute left-3 top-2.5" /><input id="board-search" className="input !pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter board" /></div><span className="muted self-center text-[10px]">{visible.length} evidence-based cards</span></div>
    <nav className="mobile-column-jump" aria-label="Jump to board column">{boardColumns.map((column, index) => <a className="btn" key={column} href={`#board-column-${index}`}>{column}</a>)}</nav>
    <div className="kanban-scroll" role="region" aria-label="Task board columns" tabIndex={0}><div className="kanban">{boardColumns.map((column, index) => <section id={`board-column-${index}`} className="kanban-column" key={column} aria-label={`${column}, ${visible.filter((item) => item.column === column).length} cards`} onDragOver={(event) => event.preventDefault()} onDragEnter={(event) => event.currentTarget.classList.add("drop-target")} onDragLeave={(event) => event.currentTarget.classList.remove("drop-target")} onDrop={(event) => { event.preventDefault(); event.currentTarget.classList.remove("drop-target"); if (dragId.current) move(dragId.current, column); dragId.current = null; }}><h2 className="kanban-heading">{column}<span>{String(visible.filter((item) => item.column === column).length).padStart(2, "0")}</span></h2>{visible.filter((item) => item.column === column).map((item) => <article className="kanban-card" key={item.id} draggable onDragStart={(event) => { dragId.current = item.id; event.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { dragId.current = null; }}><h3>{item.title}</h3><p>{item.detail}</p><EvidenceTag tone={item.id === "day3" ? "success" : "warning"}>{item.evidence}</EvidenceTag><label className="field mt-3"><span className="sr-only">Move {item.title} to column</span><select className="select" aria-label={`Move ${item.title} to column`} value={item.column} onChange={(event) => move(item.id, event.target.value as BoardColumn)}>{boardColumns.map((option) => <option key={option}>{option}</option>)}</select></label></article>)}{!visible.some((item) => item.column === column) && <p className="kanban-empty">No cards in this column</p>}</section>)}</div></div>
    {changed && <p role="status" className="warning mt-3 text-[10px]">Board positions changed for this session only; evidence labels remain the supplied snapshot.</p>}
  </>;
}
