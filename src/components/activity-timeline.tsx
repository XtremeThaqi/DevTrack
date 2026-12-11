"use client";

import { useMemo } from "react";
import { History } from "lucide-react";
import {
  formatTimelineDate,
  timelineKindLabel,
  timelineView,
  type SavedTimelineRecords,
} from "@/lib/timeline";
import { GitHubActivity, useGitHubActivity } from "./github-activity";
import { EmptyState, EvidenceTag, ExternalLink, Panel } from "./ui";

const noteClass = { status: "muted", alert: "blocked", muted: "muted" } as const;

// The Overview's activity area: one GitHub request feeds both the timeline
// and the existing repository panel.
export function OverviewActivity({
  projectId,
  saved,
  savedError,
}: {
  projectId: string;
  saved: SavedTimelineRecords;
  savedError?: string;
}) {
  const github = useGitHubActivity(projectId);
  const view = useMemo(
    () => timelineView({ saved, savedError, github: { result: github.result, error: github.error, loading: github.loading } }),
    [saved, savedError, github.result, github.error, github.loading],
  );

  return (
    <>
      <div className="mt-5">
        <Panel title="Activity timeline" subtitle="Saved records and GitHub activity, newest first">
          {[view.savedNote, view.githubNote].map((note) =>
            note ? (
              <p
                key={note.text}
                role={note.tone === "alert" ? "alert" : note.tone === "status" ? "status" : undefined}
                className={`${noteClass[note.tone]} mb-3 text-[11px]`}
              >
                {note.text}
              </p>
            ) : null,
          )}
          {view.items.length ? (
            <ol className="rule-list" aria-label="Activity, newest first">
              {view.items.map((item) => (
                <li key={item.id}>
                  <History size={14} className="muted mt-0.5 flex-none" aria-hidden="true" />
                  <div className="min-w-0">
                    <strong className="[overflow-wrap:anywhere]">
                      {item.href ? <ExternalLink href={item.href}>{item.title}</ExternalLink> : item.title}
                    </strong>
                    <p>
                      {item.source === "github" ? "GitHub" : "Saved"} · {item.detail}
                    </p>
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
          ) : view.emptyMessage ? (
            <EmptyState compact title="No activity yet" description={view.emptyMessage} />
          ) : null}
        </Panel>
      </div>
      <GitHubActivity github={github} />
    </>
  );
}
