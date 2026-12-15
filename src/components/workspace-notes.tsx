"use client";

import { safeExternalHref } from "@/lib/safe-url";
import { noteTypes, type NoteFilter, type NoteType } from "@/lib/project-sections";
import { isReviewNote, isVerificationNote } from "@/lib/verification";
import { formatTimelineDate, timelineTime } from "@/lib/timeline";
import type { Document, Log, ProjectData } from "@/state/project-records";
import { EmptyState, EvidenceTag, Panel } from "./ui";

export const noteTypeLabel: Record<NoteType, string> = {
  days: "Development day",
  verification: "Verification note",
  review: "Review note",
};

export type NoteItem =
  | { type: "days"; record: Log; title: string; body: string; date: string }
  | { type: "verification" | "review"; record: Document; title: string; body: string; date: string };

// Development days, verification notes and review notes, newest first.
// A development day sorts by the day it happened, a note by when it was added.
export function noteItems(data: Pick<ProjectData, "development_logs" | "project_documents">): NoteItem[] {
  const items: NoteItem[] = [
    ...data.development_logs.map((record) => ({
      type: "days" as const, record, title: record.title, body: record.body, date: record.occurred_on ?? record.created_at,
    })),
    ...data.project_documents.flatMap((record) => {
      const type = isVerificationNote(record) ? "verification" as const : isReviewNote(record) ? "review" as const : null;
      return type ? [{ type, record, title: record.title, body: record.body_markdown, date: record.created_at }] : [];
    }),
  ];
  return items.sort((a, b) => (timelineTime(b.date) ?? 0) - (timelineTime(a.date) ?? 0) || a.record.id.localeCompare(b.record.id));
}

const emptyText: Record<NoteFilter, { title: string; description: string }> = {
  all: { title: "No notes yet", description: "Record a day of work, a verification you did by hand, or review feedback." },
  days: { title: "No development days", description: "Record a day of work with its evidence state." },
  verification: { title: "No verification notes", description: "Add a note when you check a test run, command output or manual test by hand." },
  review: { title: "No review notes", description: "Capture mentor feedback or questions here." },
};

export function WorkspaceNotes({ data, filter, onFilter, onEdit, onDelete }: {
  data: ProjectData;
  filter: NoteFilter;
  onFilter: (filter: NoteFilter) => void;
  onEdit: (item: NoteItem) => void;
  onDelete: (item: NoteItem) => void;
}) {
  const all = noteItems(data);
  const shown = filter === "all" ? all : all.filter((item) => item.type === filter);
  return (
    <>
      <div className="toolbar">
        <label className="field field-inline" htmlFor="note-filter">
          Show
          <select id="note-filter" className="select" value={filter} onChange={(event) => onFilter(event.target.value as NoteFilter)}>
            {noteTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label} ({type.value === "all" ? all.length : all.filter((item) => item.type === type.value).length})
              </option>
            ))}
          </select>
        </label>
      </div>
      <Panel>
        {shown.length ? (
          shown.map((item) => {
            const link = item.type === "days" ? safeExternalHref(item.record.source_url) : null;
            return (
              <article className="detail-row" key={`${item.type}:${item.record.id}`}>
                <div>
                  <h3>{item.title}</h3>
                  <p className="note-meta">
                    {filter === "all" && <EvidenceTag>{noteTypeLabel[item.type].toUpperCase()}</EvidenceTag>}
                    <time dateTime={item.date}>{formatTimelineDate(item.date)}</time>
                    {item.type === "days" && item.record.evidence_state && (
                      <EvidenceTag tone="success">{item.record.evidence_state}</EvidenceTag>
                    )}
                    {link && (
                      <a className="inline-link" href={link} target="_blank" rel="noopener noreferrer">
                        Evidence link<span className="sr-only"> for {item.title} (opens in new tab)</span>
                      </a>
                    )}
                  </p>
                  {item.body && <p className="secondary whitespace-pre-wrap text-[12px]">{item.body}</p>}
                </div>
                <div className="flex gap-2">
                  <button className="btn" onClick={() => onEdit(item)}>
                    Edit<span className="sr-only"> {item.title}</span>
                  </button>
                  <button className="btn" onClick={() => onDelete(item)}>
                    Delete<span className="sr-only"> {item.title}</span>
                  </button>
                </div>
              </article>
            );
          })
        ) : (
          <EmptyState {...emptyText[filter]} />
        )}
      </Panel>
    </>
  );
}
