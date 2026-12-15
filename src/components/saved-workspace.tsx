"use client";
import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, Check, Layers, Plus } from "lucide-react";
import { boardColumns, type BoardColumn, type Project } from "@/lib/mock-data";
import { SectionSkeleton } from "./workspace-skeleton";
import { dataRequest } from "@/lib/data-client";
import type { Document, Log, Milestone, ProjectData, ProjectRecords, Report, Task } from "@/state/project-records";
import { useDemo } from "@/state/demo-context";
import { runExclusive } from "@/lib/run-exclusive";
import { formatDeadline } from "@/lib/utils";
import { findProjectSection, type NoteFilter, type NoteType, type ProjectSectionKey } from "@/lib/project-sections";
import { newVerificationKey } from "@/lib/verification";
import { OverviewActivity } from "./activity-timeline";
import { WorkspaceBoard, formatDue } from "./workspace-board";
import { WorkspaceNotes, noteItems, noteTypeLabel, type NoteItem } from "./workspace-notes";
import { WorkspaceDocs } from "./workspace-docs";
import { EmptyState, EvidenceTag, LoadingStatus, Metric, Modal, PageHeading, Panel } from "./ui";
import { CardMenu } from "./card-menu";
import { formatDay } from "@/lib/dates";

type Collection = keyof ProjectData;
type AnyRecord = Task | Milestone | Log | Document | Report;
// What the editor is for. A note's type decides where it is stored: a
// development day is a development log; verification and review notes are
// project documents. newNote lets the type be chosen while creating.
type Editor = { resource: Collection; id?: string; noteType?: NoteType; newNote?: boolean } | null;
const labels: Record<Collection, string> = {
  tasks: "task",
  milestones: "milestone",
  development_logs: "dev log",
  project_documents: "document",
  saved_reports: "report",
};
const noteResource = (type: NoteType): Collection => (type === "days" ? "development_logs" : "project_documents");
const editorLabel = (editor: NonNullable<Editor>) =>
  editor.noteType ? noteTypeLabel[editor.noteType].toLowerCase() : labels[editor.resource];
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const statusTone = { Active: "success", Paused: "warning", Completed: "cyan", Unspecified: "neutral" } as const;

export function SavedWorkspace({
  project,
  records,
  section,
  noteFilter: initialNoteFilter,
}: {
  project: Project;
  records: ProjectRecords;
  section: ProjectSectionKey;
  noteFilter: NoteFilter;
}) {
  const { account } = useDemo();
  const { data, loaded, loading, error: loadError, load } = records;
  const [actionError, setError] = useState("");
  const error = loadError || actionError;
  const reload = useCallback(async () => {
    setError("");
    await load();
  }, [load]);
  const [message, setMessage] = useState("");
  const [noteFilter, setNoteFilter] = useState(initialNoteFilter);
  const [editor, setEditor] = useState<Editor>(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    body: "",
    date: "",
    column: "Planned" as BoardColumn,
    kind: "note",
    evidence: "",
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const savingLock = useRef(false);
  // Stable on purpose: Modal re-runs its focus effect when onClose changes, and
  // a new function on every keystroke moved focus back to the first field.
  const closeEditor = useCallback(() => {
    if (!savingLock.current) setEditor(null);
  }, []);
  const selected = findProjectSection(section);
  const openEditor = (target: NonNullable<Editor>, record?: AnyRecord) => {
    const has = (key: string) => record !== undefined && key in record;
    setForm({
      title: record?.title ?? "",
      description: has("description") ? (record as Task).description : "",
      body: has("body") ? (record as Log).body : has("body_markdown") ? (record as Document).body_markdown : "",
      date: has("target_date")
        ? ((record as Milestone).target_date ?? "")
        : has("occurred_on")
          ? ((record as Log).occurred_on ?? "")
          : has("due_at")
            ? (formatDue((record as Task).due_at)?.day ?? "")
            : "",
      column: has("column_name") ? (record as Task).column_name : "Planned",
      kind: has("kind") ? (record as Document).kind : "note",
      evidence: has("evidence_state") ? ((record as Log).evidence_state ?? "") : "",
    });
    setFormError("");
    setEditor({ ...target, id: record?.id });
  };
  const editNote = (item: NoteItem) => openEditor({ resource: noteResource(item.type), noteType: item.type }, item.record);
  const newNote = () => {
    const type = noteFilter === "all" ? "days" : noteFilter;
    openEditor({ resource: noteResource(type), noteType: type, newNote: true });
  };
  const changeNoteFilter = (filter: NoteFilter) => {
    setNoteFilter(filter);
    // Kept in the address, so the filtered list can be bookmarked or shared.
    const url = new URL(window.location.href);
    if (filter === "all") url.searchParams.delete("type");
    else url.searchParams.set("type", filter);
    window.history.replaceState(null, "", url);
  };
  const payload = () => {
    if (!editor) return null;
    const common = { project_id: project.id, title: form.title.trim() };
    if (editor.resource === "tasks")
      return {
        ...common,
        description: form.description,
        column_name: form.column,
        // Midday UTC, so the day is the same in every time zone.
        due_at: form.date ? `${form.date}T12:00:00Z` : null,
      };
    if (editor.resource === "milestones")
      return { ...common, description: form.description, target_date: form.date || null };
    if (editor.resource === "development_logs")
      return { ...common, body: form.body, occurred_on: form.date || null, evidence_state: form.evidence || null };
    if (editor.noteType === "verification")
      return { ...common, body_markdown: form.body, kind: "note", ...(editor.id ? {} : { source_key: newVerificationKey() }) };
    if (editor.noteType === "review") return { ...common, body_markdown: form.body, kind: "review" };
    if (editor.resource === "project_documents") return { ...common, body_markdown: form.body, kind: form.kind };
    return { ...common, body_markdown: form.body, source_note: "User-authored from saved DevTrack records" };
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;
    const current = editor;
    await runExclusive(savingLock, async () => {
      setSaving(true);
      setFormError("");
      try {
        await dataRequest(current.resource, current.id ? "PATCH" : "POST", payload(), current.id ? { id: current.id } : undefined);
        // Success: clear the form and close it. On failure the text stays.
        setForm((value) => ({ ...value, title: "", body: "" }));
        setEditor(null);
        setMessage(`${capitalize(editorLabel(current))} saved.`);
        await reload();
      } catch (cause) {
        setFormError(cause instanceof Error ? cause.message : "Could not save.");
      } finally {
        setSaving(false);
      }
    });
  };
  const remove = async (resource: Collection, id: string, label = labels[resource]) => {
    if (!window.confirm(`Delete this ${label}?`)) return;
    try {
      await dataRequest(resource, "DELETE", undefined, { id });
      setMessage(`${capitalize(label)} deleted.`);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete.");
    }
  };
  const patch = async (resource: Collection, id: string, input: Record<string, unknown>, done: string) => {
    try {
      await dataRequest(resource, "PATCH", input, { id });
      setMessage(done);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update.");
    }
  };
  // One change at a time per milestone, so a double click can't send two.
  const [togglingMilestone, setTogglingMilestone] = useState<string | null>(null);
  const toggleMilestone = async (item: Milestone) => {
    if (togglingMilestone) return;
    setTogglingMilestone(item.id);
    await patch(
      "milestones",
      item.id,
      { completed_at: item.completed_at ? null : new Date().toISOString() },
      item.completed_at ? `${item.title} reopened.` : `${item.title} completed.`,
    );
    setTogglingMilestone(null);
  };
  const moveTask = (task: Task, column: BoardColumn) =>
    patch(
      "tasks",
      task.id,
      { column_name: column, completed_at: column === "Verified" ? new Date().toISOString() : null },
      `${task.title} moved to ${column}.`,
    );

  const verified = data.tasks.filter((task) => task.column_name === "Verified").length;
  const completedMilestones = data.milestones.filter((milestone) => milestone.completed_at).length;
  const action: Partial<Record<ProjectSectionKey, ReactNode>> = {
    board: (
      <button className="btn btn-primary" onClick={() => openEditor({ resource: "tasks" })}>
        <Plus size={14} aria-hidden="true" /> New task
      </button>
    ),
    notes: (
      <button className="btn btn-primary" onClick={newNote}>
        <Plus size={14} aria-hidden="true" /> New note
      </button>
    ),
  };
  const deadline = formatDeadline(project.deadline);

  return (
    <>
      {section === "overview" ? (
        <div className="project-header">
          <PageHeading title={project.name} description={project.description || undefined} />
          <dl className="project-facts">
            <div><dt>Status</dt><dd><EvidenceTag tone={statusTone[project.status]}>{project.status.toUpperCase()}</EvidenceTag></dd></div>
            {project.stack && <div><dt>Stack</dt><dd><Layers size={13} aria-hidden="true" />{project.stack}</dd></div>}
            <div><dt>Deadline</dt><dd><CalendarDays size={13} aria-hidden="true" />{deadline ?? "None set"}</dd></div>
          </dl>
        </div>
      ) : (
        <PageHeading title={selected?.label ?? "Project"} action={action[section]} />
      )}
      {loading && <LoadingStatus>Loading project records…</LoadingStatus>}
      {!loaded && loading && <SectionSkeleton section={section} />}
      {error && (
        <p role="alert" className="blocked my-4">
          {error}{" "}
          <button className="btn" onClick={() => void reload()}>
            Retry
          </button>
        </p>
      )}
      {message && (
        <p role="status" className="success my-4">
          {message}
        </p>
      )}
      {loaded && (
        <>
          {section === "overview" && (
            <>
              <div className="metrics-strip">
                <Metric label="Tasks" value={String(data.tasks.length)} />
                <Metric label="Verified tasks" value={String(verified)} tone="success" />
                <Metric label="Milestones done" value={`${completedMilestones} / ${data.milestones.length}`} />
                <Metric label="Notes" value={String(noteItems(data).length)} />
              </div>
              <Panel
                title="Milestones"
                action={
                  <button className="btn" onClick={() => openEditor({ resource: "milestones" })}>
                    <Plus size={13} aria-hidden="true" /> Add
                  </button>
                }
              >
                {data.milestones.length ? (
                  <ul className="milestone-list">
                    {data.milestones.map((item) => {
                      const target = formatDay(item.target_date);
                      return (
                        <li className={`milestone-row ${item.completed_at ? "milestone-done" : ""}`} key={item.id}>
                          <div className="milestone-main">
                            <input
                              type="checkbox"
                              className="milestone-check"
                              aria-label={`Mark ${item.title} complete`}
                              // Shows the new state at once; reverts if the save fails.
                              checked={togglingMilestone === item.id ? !item.completed_at : Boolean(item.completed_at)}
                              aria-disabled={togglingMilestone === item.id || undefined}
                              onChange={() => void toggleMilestone(item)}
                            />
                            <span className="milestone-text">
                              <span className="milestone-title">{item.title}</span>
                              <small className="muted">
                                {target ? <time dateTime={item.target_date ?? undefined}>{target}</time> : "No target date"}
                              </small>
                            </span>
                          </div>
                          <CardMenu
                            title={item.title}
                            onEdit={() => openEditor({ resource: "milestones" }, item)}
                            onDelete={() => void remove("milestones", item.id)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState title="No milestones" description="Add a milestone to track a target." compact />
                )}
              </Panel>
              <OverviewActivity projectId={project.id} saved={data} savedError={error} github={account.github} />
            </>
          )}
          {section === "board" && (
            <WorkspaceBoard
              tasks={data.tasks}
              onMove={moveTask}
              onEdit={(task) => openEditor({ resource: "tasks" }, task)}
              onDelete={(task) => void remove("tasks", task.id)}
            />
          )}
          {section === "notes" && (
            <WorkspaceNotes
              data={data}
              filter={noteFilter}
              onFilter={changeNoteFilter}
              onEdit={editNote}
              onDelete={(item) => void remove(noteResource(item.type), item.record.id, noteTypeLabel[item.type].toLowerCase())}
            />
          )}
          {section === "docs" && (
            <WorkspaceDocs
              data={data}
              onNewDocument={() => openEditor({ resource: "project_documents" })}
              onNewReport={() => openEditor({ resource: "saved_reports" })}
              onEditDocument={(item) => openEditor({ resource: "project_documents" }, item)}
              onEditReport={(item) => openEditor({ resource: "saved_reports" }, item)}
              onDeleteDocument={(item) => void remove("project_documents", item.id)}
              onDeleteReport={(item) => void remove("saved_reports", item.id)}
            />
          )}
        </>
      )}
      <Modal
        open={editor !== null}
        title={editor ? `${editor.id ? "Edit" : "New"} ${editor.newNote ? "note" : editorLabel(editor)}` : "Record"}
        onClose={closeEditor}
      >
        <form className="modal-content form-grid" onSubmit={(event) => void save(event)} onInput={() => setFormError("")}>
          {editor?.newNote && editor.noteType && (
            <label className="field form-wide">
              Type{" "}
              <select
                className="select"
                value={editor.noteType}
                onChange={(event) => {
                  const type = event.target.value as NoteType;
                  setEditor({ ...editor, noteType: type, resource: noteResource(type) });
                }}
              >
                {(Object.keys(noteTypeLabel) as NoteType[]).map((type) => (
                  <option key={type} value={type}>{noteTypeLabel[type]}</option>
                ))}
              </select>
            </label>
          )}
          <label className="field form-wide">
            Title{" "}
            <input className="input" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required maxLength={160} />
          </label>
          {(editor?.resource === "tasks" || editor?.resource === "milestones") && (
            <label className="field form-wide">
              Description{" "}
              <textarea className="textarea" rows={3} maxLength={4000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </label>
          )}
          {(editor?.resource === "development_logs" || editor?.resource === "project_documents" || editor?.resource === "saved_reports") && (
            <label className="field form-wide">
              {editor.resource === "saved_reports" ? "Markdown report" : "Body"}{" "}
              <textarea
                className="textarea"
                rows={8}
                maxLength={editor.resource === "development_logs" ? 12000 : 100000}
                required={editor.resource === "saved_reports"}
                value={form.body}
                onChange={(event) => setForm({ ...form, body: event.target.value })}
              />
            </label>
          )}
          {editor?.resource === "tasks" && (
            <label className="field">
              Column{" "}
              <select className="select" value={form.column} onChange={(event) => setForm({ ...form, column: event.target.value as BoardColumn })}>
                {boardColumns.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          {(editor?.resource === "tasks" || editor?.resource === "milestones" || editor?.resource === "development_logs") && (
            <label className="field">
              {editor.resource === "tasks" ? "Due date" : editor.resource === "milestones" ? "Target date" : "Occurred on"}{" "}
              <input className="input" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
            </label>
          )}
          {editor?.resource === "project_documents" && !editor.noteType && (
            <label className="field">
              Document type{" "}
              <select className="select" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
                <option value="note">Note</option>
                <option value="api">API</option>
                <option value="architecture">Architecture</option>
              </select>
            </label>
          )}
          {editor?.resource === "development_logs" && (
            <label className="field">
              Evidence state{" "}
              <select className="select" value={form.evidence} onChange={(event) => setForm({ ...form, evidence: event.target.value })}>
                <option value="">Unspecified</option>
                <option value="implemented">Implemented</option>
                <option value="verified">Verified</option>
                <option value="reviewed">Reviewed</option>
                <option value="merged">Merged</option>
              </select>
            </label>
          )}
          <div className="form-actions">
            <button type="button" className="btn" onClick={closeEditor} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Check size={14} aria-hidden="true" /> {saving ? "Saving…" : "Save"}
            </button>
          </div>
          {saving && (
            <p role="status" className="muted form-wide text-[11px]">
              Saving {editor ? editorLabel(editor) : "record"}…
            </p>
          )}
          {formError && !saving && (
            <p role="alert" className="blocked form-wide text-[11px]">
              {formError}
            </p>
          )}
        </form>
      </Modal>
    </>
  );
}
