"use client";

import { useMemo, useState } from "react";
import { History } from "lucide-react";
import {
  formatTimelineDate,
  timelineKindLabel,
  timelineView,
  type SavedTimelineRecords,
} from "@/lib/timeline";
import { GitHubActivity, useGitHubActivity } from "./github-activity";
import { EvidenceTag, ExternalLink, Panel } from "./ui";

const noteClass = { status: "muted", alert: "blocked", muted: "muted" } as const;
export const timelinePreview = 6;

// The Overview's activity: the latest entries, with the rest one click away.
// GitHub is read only when the server has a GitHub token (github); one
// request then feeds both the timeline and the repository panels. With no
// entries and nothing to report, the panel is left out.
export function OverviewActivity({
  projectId,
  saved,
  savedError,
  github: githubEnabled,
}: {
  projectId: string;
  saved: SavedTimelineRecords;
  savedError?: string;
  github: boolean;
}) {
  const github = useGitHubActivity(projectId, githubEnabled);
  const [showAll, setShowAll] = useState(false);
  const view = useMemo(
    () => timelineView({ saved, savedError, github: { result: github.result, error: github.error, loading: github.loading } }),
    [saved, savedError, github.result, github.error, github.loading],
  );
  const notes = [view.savedNote, view.githubNote].filter((note) => note !== null);
  const items = showAll ? view.items : view.items.slice(0, timelinePreview);

  return (
    <>
      {(view.items.length > 0 || notes.length > 0) && (
        <Panel title="Activity" className="mt-5">
          {notes.map((note) => (
            <p
              key={note.text}
              role={note.tone === "alert" ? "alert" : note.tone === "status" ? "status" : undefined}
              className={`${noteClass[note.tone]} mb-3 text-[11px]`}
            >
              {note.text}
            </p>
          ))}
          {items.length > 0 && (
            <ol className="rule-list" aria-label="Activity, newest first" id={`activity-${projectId}`}>
              {items.map((item) => (
                <li key={item.id}>
                  <History size={14} className="muted mt-0.5 flex-none" aria-hidden="true" />
                  <div className="min-w-0">
                    <strong className="[overflow-wrap:anywhere]">
                      {item.href ? <ExternalLink href={item.href}>{item.title}</ExternalLink> : item.title}
                    </strong>
                    <p>{item.source === "github" ? `GitHub · ${item.detail}` : item.detail}</p>
                  </div>
                  <span className="ml-auto flex flex-none flex-col items-end gap-1">
                    <EvidenceTag tone={item.source === "github" ? "cyan" : "neutral"}>
                      {timelineKindLabel[item.kind].toUpperCase()}
                    </EvidenceTag>
                    <time className="muted text-[10.5px]" dateTime={item.date}>
                      {formatTimelineDate(item.date)}
                    </time>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {view.items.length > timelinePreview && (
            <button
              type="button"
              className="btn mt-3"
              aria-expanded={showAll}
              aria-controls={`activity-${projectId}`}
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? "Show fewer" : `Show all ${view.items.length}`}
            </button>
          )}
        </Panel>
      )}
      {githubEnabled && <GitHubActivity github={github} />}
    </>
  );
}
