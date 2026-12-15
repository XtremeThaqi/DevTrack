"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listAll } from "@/lib/data-client";
import type { BoardColumn } from "@/lib/mock-data";

type RecordBase = { id: string; project_id: string; created_at: string };
export type Task = RecordBase & {
  title: string;
  description: string;
  column_name: BoardColumn;
  due_at: string | null;
  completed_at: string | null;
};
export type Milestone = RecordBase & {
  title: string;
  description: string;
  target_date: string | null;
  completed_at: string | null;
};
export type Log = RecordBase & {
  title: string;
  body: string;
  occurred_on: string | null;
  evidence_state: string | null;
  source_url: string | null;
};
export type Document = RecordBase & {
  title: string;
  kind: "note" | "api" | "architecture" | "review";
  source_key: string | null;
  body_markdown: string;
};
export type Report = RecordBase & {
  title: string;
  body_markdown: string;
  source_note: string;
};
export type ProjectData = {
  tasks: Task[];
  milestones: Milestone[];
  development_logs: Log[];
  project_documents: Document[];
  saved_reports: Report[];
};
export const emptyProjectData: ProjectData = {
  tasks: [],
  milestones: [],
  development_logs: [],
  project_documents: [],
  saved_reports: [],
};

export type ProjectRecords = {
  data: ProjectData;
  // Set once this project's records have loaded; a later reload keeps them on
  // screen while it runs.
  loaded: boolean;
  loading: boolean;
  error: string;
  load: () => Promise<void>;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type State = { projectId: string | null; data: ProjectData; loaded: boolean; loading: boolean; error: string };

// A project's saved records, requested as soon as its page opens: in parallel
// with the project list rather than after it. The API checks that the project
// belongs to the signed-in user, so a wrong ID only gets "Project not found".
export function useProjectRecords(projectId: string | null): ProjectRecords {
  const id = projectId && uuid.test(projectId) ? projectId : null;
  const [state, setState] = useState<State>({ projectId: null, data: emptyProjectData, loaded: false, loading: false, error: "" });
  // Only the newest request's answer is used, so a slow answer for another
  // project can't replace this one's records.
  const request = useRef(0);
  const load = useCallback(async () => {
    if (!id) return;
    const current = ++request.current;
    setState((value) => value.projectId === id
      ? { ...value, loading: true, error: "" }
      : { projectId: id, data: emptyProjectData, loaded: false, loading: true, error: "" });
    try {
      const params = { project_id: id };
      const [tasks, milestones, development_logs, project_documents, saved_reports] = await Promise.all([
        listAll<Task>("tasks", params),
        listAll<Milestone>("milestones", params),
        listAll<Log>("development_logs", params),
        listAll<Document>("project_documents", params),
        listAll<Report>("saved_reports", params),
      ]);
      if (current !== request.current) return;
      setState({ projectId: id, data: { tasks, milestones, development_logs, project_documents, saved_reports }, loaded: true, loading: false, error: "" });
    } catch (cause) {
      if (current !== request.current) return;
      setState((value) => ({ ...value, loading: false, error: cause instanceof Error ? cause.message : "Workspace could not be loaded." }));
    }
  }, [id]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  const mine = state.projectId === id;
  return {
    data: mine ? state.data : emptyProjectData,
    loaded: mine && state.loaded,
    loading: !mine || state.loading,
    error: mine ? state.error : "",
    load,
  };
}
