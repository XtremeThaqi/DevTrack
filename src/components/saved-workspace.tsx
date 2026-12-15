"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { Check, Download, Plus, Search, Trash2 } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { boardColumns, type BoardColumn, type Project } from "@/lib/mock-data";
import { SectionSkeleton } from "./workspace-skeleton";
import { dataRequest, listAll } from "@/lib/data-client";
import { runExclusive } from "@/lib/run-exclusive";
import { safeExternalHref } from "@/lib/safe-url";
import { formatDeadline, projectHref } from "@/lib/utils";
import { isArchitectureDocument, isReviewNote, isVerificationNote, newVerificationKey } from "@/lib/verification";
import { CiRuns } from "./ci-runs";
import { OverviewActivity } from "./activity-timeline";
import {
  EmptyState,
  LoadingStatus,
  EvidenceTag,
  Metric,
  Modal,
  PageHeading,
  Panel,
} from "./ui";
type RecordBase = {
  id: string;
  project_id: string;
  created_at: string;
};
type Task = RecordBase & {
  title: string;
  description: string;
  column_name: BoardColumn;
  completed_at: string | null;
};
type Milestone = RecordBase & {
  title: string;
  description: string;
  target_date: string | null;
  completed_at: string | null;
};
type Log = RecordBase & {
  title: string;
  body: string;
  occurred_on: string | null;
  evidence_state: string | null;
  source_url: string | null;
};
type Document = RecordBase & {
  title: string;
  kind: "note" | "api" | "architecture" | "review";
  source_key: string | null;
  body_markdown: string;
};
type Report = RecordBase & {
  title: string;
  body_markdown: string;
  source_note: string;
};
type Data = {
  tasks: Task[];
  milestones: Milestone[];
  development_logs: Log[];
  project_documents: Document[];
  saved_reports: Report[];
};
type Collection = keyof Data;
type Editor = {
  resource: Collection;
  id?: string;
  verification?: boolean;
} | null;
const empty: Data = {
  tasks: [],
  milestones: [],
  development_logs: [],
  project_documents: [],
  saved_reports: [],
};
const labels: Record<Collection, string> = {
  tasks: "task",
  milestones: "milestone",
  development_logs: "development note",
  project_documents: "document",
  saved_reports: "report",
};
export function SavedWorkspace({
  project,
  section,
  sections,
}: {
  project: Project;
  section: string;
  sections: {
    key: string;
    label: string;
    slug: string;
  }[];
}) {
  const [data, setData] = useState<Data>(empty);
  const [loading, setLoading] = useState(true);
  // Set once the records have loaded; until then the section shows
  // placeholders. A later reload keeps the loaded records on screen.
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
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
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const savingLock = useRef(false);
  // Stable on purpose: Modal re-runs its focus effect when onClose changes, and
  // a new function on every keystroke moved focus back to the first field.
  const closeEditor = useCallback(() => {
    if (!savingLock.current) setEditor(null);
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [
        tasks,
        milestones,
        development_logs,
        project_documents,
        saved_reports,
      ] = await Promise.all([
        listAll<Task>("tasks", { project_id: project.id }),
        listAll<Milestone>("milestones", { project_id: project.id }),
        listAll<Log>("development_logs", { project_id: project.id }),
        listAll<Document>("project_documents", { project_id: project.id }),
        listAll<Report>("saved_reports", { project_id: project.id }),
      ]);
      setData({
        tasks,
        milestones,
        development_logs,
        project_documents,
        saved_reports,
      });
      setLoaded(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Workspace could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [project.id]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  const counts = useMemo(
    () =>
      boardColumns.map((name) => ({
        name,
        count: data.tasks.filter((task) => task.column_name === name).length,
      })),
    [data.tasks],
  );
  const completed = data.tasks.filter(
    (task) => task.column_name === "Verified",
  ).length;
  const completedMilestones = data.milestones.filter(
    (milestone) => milestone.completed_at,
  ).length;
  const selected = sections.find((item) => item.key === section);
  const openEditor = (
    resource: Collection,
    record?: Task | Milestone | Log | Document | Report,
    verification = false,
  ) => {
    setForm({
      title: record?.title ?? "",
      description:
        "description" in (record ?? {}) ? (record as Task).description : "",
      body:
        "body" in (record ?? {})
          ? (record as Log).body
          : "body_markdown" in (record ?? {})
            ? (record as Document).body_markdown
            : "",
      date:
        "target_date" in (record ?? {})
          ? ((record as Milestone).target_date ?? "")
          : "occurred_on" in (record ?? {})
            ? ((record as Log).occurred_on ?? "")
            : "",
      column:
        "column_name" in (record ?? {})
          ? (record as Task).column_name
          : "Planned",
      kind: "kind" in (record ?? {}) ? (record as Document).kind : "note",
      evidence:
        "evidence_state" in (record ?? {})
          ? ((record as Log).evidence_state ?? "")
          : "",
    });
    setFormError("");
    setEditor({ resource, id: record?.id, verification });
  };
  const payload = () => {
    if (!editor) return null;
    const common = { project_id: project.id, title: form.title.trim() };
    if (editor.resource === "tasks")
      return {
        ...common,
        description: form.description,
        column_name: form.column,
      };
    if (editor.resource === "milestones")
      return {
        ...common,
        description: form.description,
        target_date: form.date || null,
      };
    if (editor.resource === "development_logs")
      return {
        ...common,
        body: form.body,
        occurred_on: form.date || null,
        evidence_state: form.evidence || null,
      };
    if (editor.resource === "project_documents" && editor.verification)
      return {
        ...common,
        body_markdown: form.body,
        kind: "note",
        ...(editor.id ? {} : { source_key: newVerificationKey() }),
      };
    if (editor.resource === "project_documents")
      return { ...common, body_markdown: form.body, kind: form.kind };
    return {
      ...common,
      body_markdown: form.body,
      source_note: "User-authored from saved DevTrack records",
    };
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;
    const current = editor;
    await runExclusive(savingLock, async () => {
      setSaving(true);
      setFormError("");
      try {
        await dataRequest(
          current.resource,
          current.id ? "PATCH" : "POST",
          payload(),
          current.id ? { id: current.id } : undefined,
        );
        // Success: clear the form and close it. On failure the text stays.
        setForm((value) => ({ ...value, title: "", body: "" }));
        setEditor(null);
        setMessage(
          current.verification
            ? "Verification note saved."
            : `${labels[current.resource]} saved.`,
        );
        await load();
      } catch (cause) {
        setFormError(cause instanceof Error ? cause.message : "Could not save.");
      } finally {
        setSaving(false);
      }
    });
  };
  const remove = async (resource: Collection, id: string) => {
    if (!window.confirm(`Delete this ${labels[resource]}?`)) return;
    try {
      await dataRequest(resource, "DELETE", undefined, { id });
      setMessage(`${labels[resource]} deleted.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete.");
    }
  };
  const patch = async (
    resource: Collection,
    id: string,
    input: Record<string, unknown>,
  ) => {
    try {
      await dataRequest(resource, "PATCH", input, { id });
      setMessage(`${labels[resource]} updated.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update.");
    }
  };
  const exportReport = (report: Report) => {
    const file = new Blob([`# ${report.title}\n\n${report.body_markdown}\n`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${
      report.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "report"
    }.md`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const filteredTasks = data.tasks.filter((task) =>
    `${task.title} ${task.description}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow={`DevTrack / ${project.name}`}
        title={selected?.label ?? "Project"}
        description={
          project.kind === "populated"
            ? "Saved Sofra snapshot. Repository status is not synchronized."
            : "Saved project workspace."
        }
        action={
          section === "board" ? (
            <button
              className="btn btn-primary"
              onClick={() => openEditor("tasks")}
            >
              <Plus size={14} /> New task
            </button>
          ) : section === "days" ? (
            <button
              className="btn btn-primary"
              onClick={() => openEditor("development_logs")}
            >
              <Plus size={14} /> New note
            </button>
          ) : section === "reports" ? (
            <button
              className="btn btn-primary"
              onClick={() => openEditor("saved_reports")}
            >
              <Plus size={14} /> New report
            </button>
          ) : undefined
        }
      />
      <div className="tabs" role="navigation" aria-label="Project sections">
        {sections.map((item) => (
          <Link
            className={`tab ${item.key === section ? "tab-active" : ""}`}
            key={item.key}
            href={projectHref(project.id, item.slug)}
            aria-current={item.key === section ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </div>
      {loading && section !== "tests" && (
        <LoadingStatus>Loading saved records…</LoadingStatus>
      )}
      {!loaded && loading && section !== "tests" && (
        <SectionSkeleton section={section} />
      )}
      {error && section !== "tests" && (
        <p role="alert" className="blocked my-4">
          {error}{" "}
          <button className="btn" onClick={() => void load()}>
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
                <Metric
                  label="Tasks"
                  value={String(data.tasks.length)}
                  note="Saved records"
                />
                <Metric
                  label="Verified tasks"
                  value={String(completed)}
                  note="Current board status"
                  tone="success"
                />
                <Metric
                  label="Milestones"
                  value={`${completedMilestones}/${data.milestones.length}`}
                  note="Completed / total"
                />
                <Metric
                  label="Development notes"
                  value={String(data.development_logs.length)}
                  note="Saved entries"
                />
              </div>
              <div className="dashboard-grid">
                <Panel
                  title="Task status distribution"
                  subtitle="Current saved tasks"
                >
                  {data.tasks.length ? (
                    <div
                      className="h-[250px]"
                      role="img"
                      aria-label={counts
                        .map((item) => `${item.name}: ${item.count}`)
                        .join(", ")}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={counts}
                          margin={{ top: 10, right: 10, bottom: 30, left: -20 }}
                        >
                          <CartesianGrid stroke="#30343b" vertical={false} />
                          <XAxis
                            dataKey="name"
                            tick={{ fill: "#9ca3af", fontSize: 10 }}
                            angle={-24}
                            textAnchor="end"
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: "#9ca3af", fontSize: 10 }}
                          />
                          <Tooltip
                            contentStyle={{
                              background: "#1d2127",
                              border: "1px solid #3b4149",
                              color: "#fff",
                            }}
                          />
                          <Bar
                            dataKey="count"
                            fill="#48d6ca"
                            radius={[3, 3, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState
                      title="No task data"
                      description="Create a task to see its current status."
                      compact
                    />
                  )}
                </Panel>
                <Panel
                  title="Milestones"
                  action={
                    <button
                      className="btn"
                      onClick={() => openEditor("milestones")}
                    >
                      <Plus size={13} /> Add
                    </button>
                  }
                >
                  {data.milestones.length ? (
                    data.milestones.map((item) => (
                      <div className="detail-row" key={item.id}>
                        <span>
                          {item.title}
                          <small className="muted ml-2 whitespace-nowrap">
                            {item.target_date ?? "No target"}
                          </small>
                        </span>
                        <div className="flex gap-2">
                          <button
                            className="btn"
                            onClick={() =>
                              void patch("milestones", item.id, {
                                completed_at: item.completed_at
                                  ? null
                                  : new Date().toISOString(),
                              })
                            }
                          >
                            {item.completed_at ? "Completed" : "Mark complete"}
                            <span className="sr-only">
                              {item.completed_at
                                ? `: ${item.title}. Select to reopen.`
                                : ` ${item.title}`}
                            </span>
                          </button>
                          <button
                            className="icon-button"
                            aria-label={`Edit ${item.title}`}
                            onClick={() => openEditor("milestones", item)}
                          >
                            Edit
                          </button>
                          <button
                            className="icon-button"
                            aria-label={`Delete ${item.title}`}
                            onClick={() => void remove("milestones", item.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <EmptyState
                      title="No milestones"
                      description="Add a milestone to track a target."
                      compact
                    />
                  )}
                </Panel>
              </div>
              <div className="dashboard-grid mt-5">
                <Panel title="Upcoming deadline">
                  <p className="secondary">
                    {formatDeadline(project.deadline) ?? "No deadline set"}
                  </p>
                </Panel>
                <Panel title="Development activity">
                  <p className="secondary">
                    {data.development_logs.length
                      ? `${data.development_logs.length} saved development notes`
                      : "No dated activity has been recorded."}
                  </p>
                </Panel>
              </div>
              <OverviewActivity projectId={project.id} saved={data} savedError={error} />
            </>
          )}
          {section === "board" && (
            <>
              <div className="toolbar">
                <label className="sr-only" htmlFor="saved-board-search">
                  Search tasks
                </label>
                <div className="relative">
                  <Search size={15} className="muted absolute left-3 top-2.5" />
                  <input
                    id="saved-board-search"
                    className="input !pl-9"
                    placeholder="Search tasks"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
              </div>
              <nav
                className="mobile-column-jump"
                aria-label="Jump to board column"
              >
                {boardColumns.map((column, index) => (
                  <a
                    className="btn"
                    key={column}
                    href={`#board-column-${index}`}
                  >
                    {column}
                  </a>
                ))}
              </nav>
              {/* Focusable so keyboard users can scroll the columns sideways,
                  even when the board has no cards to tab to. */}
              <div
                className="kanban-scroll"
                role="region"
                aria-label="Task board columns"
                tabIndex={0}
              >
                <div className="kanban">
                  {boardColumns.map((column, index) => (
                    <section
                      className="kanban-column"
                      key={column}
                      id={`board-column-${index}`}
                      aria-label={`${column}, ${filteredTasks.filter((task) => task.column_name === column).length} tasks`}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const id = event.dataTransfer.getData("text/plain");
                        if (id)
                          void patch("tasks", id, {
                            column_name: column,
                            completed_at:
                              column === "Verified"
                                ? new Date().toISOString()
                                : null,
                          });
                      }}
                    >
                      <h2 className="kanban-heading">
                        {column}
                        <span>
                          {
                            filteredTasks.filter(
                              (task) => task.column_name === column,
                            ).length
                          }
                        </span>
                      </h2>
                      {filteredTasks
                        .filter((task) => task.column_name === column)
                        .map((task) => (
                          <article
                            key={task.id}
                            className="kanban-card"
                            draggable
                            onDragStart={(event) =>
                              event.dataTransfer.setData("text/plain", task.id)
                            }
                          >
                            <h3>{task.title}</h3>
                            <p>{task.description || "No description"}</p>
                            <label className="field mt-3">
                              <span className="sr-only">Move {task.title}</span>
                              <select
                                className="select"
                                value={task.column_name}
                                onChange={(event) =>
                                  void patch("tasks", task.id, {
                                    column_name: event.target.value,
                                    completed_at:
                                      event.target.value === "Verified"
                                        ? new Date().toISOString()
                                        : null,
                                  })
                                }
                              >
                                {boardColumns.map((name) => (
                                  <option key={name}>{name}</option>
                                ))}
                              </select>
                            </label>
                            <div className="flex gap-2 mt-3">
                              <button
                                className="btn"
                                onClick={() => openEditor("tasks", task)}
                              >
                                Edit<span className="sr-only"> {task.title}</span>
                              </button>
                              <button
                                className="btn"
                                onClick={() => void remove("tasks", task.id)}
                              >
                                Delete<span className="sr-only"> {task.title}</span>
                              </button>
                            </div>
                          </article>
                        ))}
                      {!filteredTasks.some(
                        (task) => task.column_name === column,
                      ) && <p className="kanban-empty">No tasks</p>}
                    </section>
                  ))}
                </div>
              </div>
            </>
          )}
          {section === "days" && (
            <Panel
              title="Development log"
              subtitle="Dated entries and evidence states"
            >
              {data.development_logs.length ? (
                data.development_logs.map((item) => (
                  <article className="detail-row" key={item.id}>
                    <div>
                      <h3>{item.title}</h3>
                      <p className="secondary text-[12px]">{item.body}</p>
                      <small className="muted">
                        {item.occurred_on ?? "Undated"}
                      </small>{" "}
                      {item.evidence_state && (
                        <EvidenceTag tone="success">
                          {item.evidence_state}
                        </EvidenceTag>
                      )}
                      {safeExternalHref(item.source_url) && (
                        <a
                          className="inline-link ml-2"
                          href={safeExternalHref(item.source_url)!}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Evidence link
                          <span className="sr-only"> for {item.title} (opens in new tab)</span>
                        </a>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        className="btn"
                        onClick={() => openEditor("development_logs", item)}
                      >
                        Edit<span className="sr-only"> {item.title}</span>
                      </button>
                      <button
                        className="btn"
                        onClick={() => void remove("development_logs", item.id)}
                      >
                        Delete<span className="sr-only"> {item.title}</span>
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <EmptyState
                  title="No development notes"
                  description="Record a day of work with its evidence state."
                />
              )}
            </Panel>
          )}
          {section === "architecture" && (
            <Panel
              title="Project documentation"
              subtitle="Architecture, API and review notes"
              action={
                <button
                  className="btn"
                  onClick={() => openEditor("project_documents")}
                >
                  <Plus size={13} /> Add document
                </button>
              }
            >
              {data.project_documents.some(isArchitectureDocument) ? (
                data.project_documents
                  .filter(isArchitectureDocument)
                  .map((item) => (
                    <article className="detail-row" key={item.id}>
                      <div>
                        <h3>{item.title}</h3>
                        <EvidenceTag>{item.kind.toUpperCase()}</EvidenceTag>
                        <p className="secondary whitespace-pre-wrap text-[12px]">
                          {item.body_markdown}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          className="btn"
                          onClick={() => openEditor("project_documents", item)}
                        >
                          Edit<span className="sr-only"> {item.title}</span>
                        </button>
                        <button
                          className="btn"
                          onClick={() =>
                            void remove("project_documents", item.id)
                          }
                        >
                          Delete<span className="sr-only"> {item.title}</span>
                        </button>
                      </div>
                    </article>
                  ))
              ) : (
                <EmptyState
                  title="No architecture notes"
                  description="Add a document to capture decisions or endpoints."
                />
              )}
            </Panel>
          )}
          {section === "reports" && (
            <div className="dashboard-grid">
              <Panel title="Saved reports" subtitle="User-authored Markdown">
                {data.saved_reports.length ? (
                  data.saved_reports.map((item) => (
                    <article key={item.id} className="detail-row">
                      <div>
                        <h3>{item.title}</h3>
                        <small className="muted">
                          {new Date(item.created_at).toLocaleDateString()}
                        </small>
                        <p className="secondary whitespace-pre-wrap text-[12px]">
                          {item.body_markdown}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          className="btn"
                          onClick={() => exportReport(item)}
                        >
                          <Download size={13} aria-hidden="true" /> Markdown
                          <span className="sr-only"> download of {item.title}</span>
                        </button>
                        <button
                          className="btn"
                          onClick={() => openEditor("saved_reports", item)}
                        >
                          Edit<span className="sr-only"> {item.title}</span>
                        </button>
                        <button
                          className="btn"
                          onClick={() => void remove("saved_reports", item.id)}
                        >
                          Delete<span className="sr-only"> {item.title}</span>
                        </button>
                      </div>
                    </article>
                  ))
                ) : (
                  <EmptyState
                    title="No reports saved"
                    description="Create a report from your known project facts and notes."
                  />
                )}
              </Panel>
              <Panel
                title="Review notes"
                action={
                  <button
                    className="btn"
                    onClick={() => {
                      openEditor("project_documents");
                      setForm((current) => ({ ...current, kind: "review" }));
                    }}
                  >
                    <Plus size={13} /> Add note
                  </button>
                }
              >
                {data.project_documents.filter(isReviewNote).length ? (
                  data.project_documents
                    .filter(isReviewNote)
                    .map((item) => (
                      <div key={item.id} className="detail-row">
                        <span>{item.title}</span>
                        <button
                          className="btn"
                          onClick={() => openEditor("project_documents", item)}
                        >
                          Edit<span className="sr-only"> {item.title}</span>
                        </button>
                      </div>
                    ))
                ) : (
                  <EmptyState
                    title="No review notes"
                    description="Capture mentor feedback or questions here."
                    compact
                  />
                )}
              </Panel>
            </div>
          )}
        </>
      )}
      {section === "tests" && (
        <div className="dashboard-grid">
          <CiRuns projectId={project.id} />
          <Panel
            title="Verification notes"
            subtitle="Saved by hand. Review notes stay in Mentor Reports."
            action={
              <button
                className="btn"
                type="button"
                disabled={loading || saving}
                onClick={() => openEditor("project_documents", undefined, true)}
              >
                <Plus size={13} /> {saving ? "Saving…" : "Add verification note"}
              </button>
            }
          >
            {loading ? (
              <p role="status" className="muted text-[11px]">
                Loading verification notes…
              </p>
            ) : error ? (
              <p role="alert" className="blocked text-[11px]">
                {error}{" "}
                <button className="btn" onClick={() => void load()}>
                  Retry
                </button>
              </p>
            ) : data.project_documents.filter(isVerificationNote).length ? (
              data.project_documents.filter(isVerificationNote).map((item) => (
                <article className="detail-row" key={item.id}>
                  <div>
                    <h3>{item.title}</h3>
                    <small className="muted">
                      {new Date(item.created_at).toLocaleDateString()}
                    </small>
                    <p className="secondary whitespace-pre-wrap text-[12px]">
                      {item.body_markdown}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn"
                      onClick={() => openEditor("project_documents", item, true)}
                    >
                      Edit<span className="sr-only"> {item.title}</span>
                    </button>
                    <button
                      className="btn"
                      onClick={() => void remove("project_documents", item.id)}
                    >
                      Delete<span className="sr-only"> {item.title}</span>
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <EmptyState
                compact
                title="No verification notes"
                description="Add a note when you check a test run, command output or manual test by hand."
              />
            )}
          </Panel>
        </div>
      )}
      <Modal
        open={editor !== null}
        title={`${editor?.id ? "Edit" : "New"} ${editor?.verification ? "verification note" : editor ? labels[editor.resource] : "record"}`}
        description="This record is saved to your account."
        onClose={closeEditor}
      >
        <form
          className="modal-content form-grid"
          onSubmit={(event) => void save(event)}
          onInput={() => setFormError("")}
        >
          <label className="field form-wide">
            Title{" "}
            <input
              className="input"
              value={form.title}
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              required
              maxLength={160}
            />
          </label>
          {(editor?.resource === "tasks" ||
            editor?.resource === "milestones") && (
            <label className="field form-wide">
              Description{" "}
              <textarea
                className="textarea"
                rows={3}
                maxLength={4000}
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />
            </label>
          )}
          {(editor?.resource === "development_logs" ||
            editor?.resource === "project_documents" ||
            editor?.resource === "saved_reports") && (
            <label className="field form-wide">
              {editor.resource === "saved_reports" ? "Markdown report" : "Body"}{" "}
              <textarea
                className="textarea"
                rows={8}
                maxLength={
                  editor.resource === "development_logs" ? 12000 : 100000
                }
                required={editor.resource === "saved_reports"}
                value={form.body}
                onChange={(event) =>
                  setForm({ ...form, body: event.target.value })
                }
              />
            </label>
          )}
          {editor?.resource === "tasks" && (
            <label className="field">
              Column{" "}
              <select
                className="select"
                value={form.column}
                onChange={(event) =>
                  setForm({
                    ...form,
                    column: event.target.value as BoardColumn,
                  })
                }
              >
                {boardColumns.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          {(editor?.resource === "milestones" ||
            editor?.resource === "development_logs") && (
            <label className="field">
              {editor.resource === "milestones" ? "Target date" : "Occurred on"}{" "}
              <input
                className="input"
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm({ ...form, date: event.target.value })
                }
              />
            </label>
          )}
          {editor?.resource === "project_documents" && !editor.verification && (
            <label className="field">
              Document type{" "}
              <select
                className="select"
                value={form.kind}
                onChange={(event) =>
                  setForm({ ...form, kind: event.target.value })
                }
              >
                <option value="note">Note</option>
                <option value="api">API</option>
                <option value="architecture">Architecture</option>
                <option value="review">Review</option>
              </select>
            </label>
          )}
          {editor?.resource === "development_logs" && (
            <label className="field">
              Evidence state{" "}
              <select
                className="select"
                value={form.evidence}
                onChange={(event) =>
                  setForm({ ...form, evidence: event.target.value })
                }
              >
                <option value="">Unspecified</option>
                <option value="implemented">Implemented</option>
                <option value="verified">Verified</option>
                <option value="reviewed">Reviewed</option>
                <option value="merged">Merged</option>
              </select>
            </label>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn"
              onClick={closeEditor}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Check size={14} />{" "}
              {saving
                ? "Saving…"
                : editor?.verification && !editor.id
                  ? "Add note"
                  : "Save"}
            </button>
          </div>
          {saving && (
            <p role="status" className="muted form-wide text-[11px]">
              Saving {editor?.verification ? "verification note" : editor ? labels[editor.resource] : "record"}…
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
