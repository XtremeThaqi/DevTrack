"use client";

import { useCallback, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Pin, Plus, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { SnapshotNotice } from "@/components/facts";
import { EmptyState, EvidenceTag, LoadingStatus, Modal, PageHeading, Skeleton } from "@/components/ui";
import { type Project, type ProjectStatus } from "@/lib/mock-data";
import { filterProjects, projectFilterOptions, projectHref } from "@/lib/utils";
import { useDemo } from "@/state/demo-context";
import { projectsSyncNote, useGitHubSyncOutcomes } from "@/lib/github-sync";

type FormState = Pick<Project, "name" | "description" | "repository" | "stack" | "startDate" | "deadline" | "status">;
const blank: FormState = { name: "", description: "", repository: "", stack: "", startDate: "", deadline: "", status: "Unspecified" };

export default function ProjectsPage() {
  const { projects, createProject, updateProject, configured, loading, error, refresh } = useDemo();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [sort, setSort] = useState("pinned");
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [confirm, setConfirm] = useState<Project | null>(null);
  const [message, setMessage] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [formError, setFormError] = useState("");
  const closeForm = useCallback(() => { setEditing(null); setFormError(""); }, []);
  const closeConfirm = useCallback(() => setConfirm(null), []);
  const filterOptions = projectFilterOptions(projects, configured);
  const syncNote = projectsSyncNote(projects, configured, useGitHubSyncOutcomes());
  // A filter that no longer matches any project falls back to "All current".
  const activeKind = filterOptions.some((option) => option.value === kind) ? kind : "all";
  const rows = filterProjects(projects, query, activeKind, sort);
  const openCreate = () => { setForm(blank); setEditing("new"); };
  const openEdit = (project: Project) => {
    setForm({ name: project.name, description: project.description, repository: project.repository ?? "", stack: project.stack ?? "", startDate: project.startDate ?? "", deadline: project.deadline ?? "", status: project.status });
    setEditing(project);
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!form.name.trim()) { setFormError("Enter a project name."); return; }
    setMutationError("");
    const input = { ...form, name: form.name.trim() };
    try {
      if (editing === "new") await createProject(input);
      else if (editing) await updateProject(editing.id, { ...input, sessionEdited: true });
      setEditing(null);
      setMessage(configured ? "Project saved." : "Updated for this session only. Reloading clears the change.");
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "Could not save project."); }
  };
  const toggleArchive = async () => {
    if (!confirm) return;
    try { setMutationError(""); await updateProject(confirm.id, { archived: !confirm.archived, sessionEdited: true }); setMessage(configured ? "Project updated." : `${confirm.archived ? "Restored" : "Archived"} for this session only.`); setConfirm(null); }
    catch (cause) { setMutationError(cause instanceof Error ? cause.message : "Could not update project."); }
  };

  return <>
    <PageHeading eyebrow="DevTrack / Directory" title="Projects" description={configured ? "Your saved project workspaces." : "One populated workspace. Example projects contain no imported data."} action={<button className="btn btn-primary" onClick={openCreate}><Plus size={14} /> New project</button>} />
    {!configured && <SnapshotNotice />}
    <div className="callout mb-5"><SlidersHorizontal size={16} /><p>{configured ? `Projects are saved to your account. ${syncNote}` : "Creating, editing, pinning, and archiving changes only this open session. Nothing is saved to a server or GitHub; a reload restores the original directory."}</p></div>
    {loading && <LoadingStatus>Loading projects…</LoadingStatus>}
    {error && <p role="alert" className="blocked mb-4">{error} <button className="btn" onClick={() => void refresh()}>Retry</button></p>}
    <div className="toolbar"><label className="sr-only" htmlFor="project-search">Search projects</label><div className="relative flex-1 min-w-[200px] max-w-[280px]"><Search size={15} className="muted absolute left-3 top-2.5" aria-hidden="true" /><input id="project-search" className="input !pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects" /></div><label className="sr-only" htmlFor="project-filter">Filter projects</label><select id="project-filter" className="select" value={activeKind} onChange={(event) => setKind(event.target.value)}>{filterOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><label className="sr-only" htmlFor="project-sort">Sort projects</label><select id="project-sort" className="select" value={sort} onChange={(event) => setSort(event.target.value)}><option value="pinned">Pinned first</option><option value="name">Name A–Z</option></select></div>
    {message && <p role="status" className="success mb-3 text-[11px]">{message}</p>}
    {mutationError && <p role="alert" className="blocked mb-3 text-[11px]">{mutationError}</p>}
    {loading ? <div aria-hidden="true">{[0, 1, 2].map((index) => <div className="project-row" key={index}><Skeleton width="34px" height={34} /><div className="project-row-body"><Skeleton width={`${30 - index * 5}%`} height={12} /><Skeleton width={`${55 - index * 8}%`} /><Skeleton width="20%" /></div><Skeleton width="180px" height={31} /></div>)}</div> : rows.length ? <div>{rows.map((project) => <article className="project-row" key={project.id}><span className="project-monogram" aria-hidden="true">{project.name[0]?.toUpperCase()}</span><div className="project-row-body"><div className="project-row-title"><h2>{project.name}</h2><EvidenceTag tone={project.kind === "populated" ? "success" : "neutral"}>{project.kind === "populated" ? "POPULATED" : project.kind === "example" ? "EXAMPLE" : configured ? "SAVED" : "SESSION DEMO"}</EvidenceTag>{project.sessionEdited && !configured && <EvidenceTag tone="cyan">SESSION EDIT</EvidenceTag>}{project.archived && <EvidenceTag tone="warning">ARCHIVED</EvidenceTag>}</div><p>{project.repository || project.description || "Details not supplied"}</p><p className={project.kind === "populated" ? "success" : "muted"}>{project.kind === "populated" ? "Supplied Sofra snapshot · no live GitHub sync" : project.kind === "example" ? "No source data imported" : configured ? "Saved project" : "Session project · no live connection"}</p></div><div className="project-row-actions"><button className="icon-button" onClick={() => void updateProject(project.id, { pinned: !project.pinned, sessionEdited: true }).catch((cause) => setMutationError(String(cause)))} aria-label={`${project.pinned ? "Unpin" : "Pin"} ${project.name}`} title={project.pinned ? "Unpin" : "Pin"}><Pin size={15} fill={project.pinned ? "currentColor" : "none"} /></button><button className="btn" onClick={() => openEdit(project)}>Edit<span className="sr-only"> {project.name}</span></button><button className="btn" onClick={() => setConfirm(project)}>{project.archived ? "Restore" : "Archive"}<span className="sr-only"> {project.name}</span></button><Link className="btn" href={projectHref(project.id)}>Open<span className="sr-only"> {project.name}</span> <ArrowRight size={13} aria-hidden="true" /></Link></div></article>)}</div> : !loading && !error && <EmptyState title={configured && !projects.length ? "No projects yet" : "No matching projects"} description={configured && !projects.length ? "Create a project to start tracking its work." : "Try a different search or filter."} />}
    <Modal open={editing !== null} title={editing === "new" ? configured ? "New project" : "New session project" : `Edit ${editing?.name ?? "project"}`} description={configured ? "Changes save to your account." : "Changes exist only in this open session; no account or repository is updated."} onClose={closeForm}>
      <form className="modal-content form-grid" onSubmit={save} onInput={() => setFormError("")}>
        <label className="field form-wide">Project name <input className="input" required maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
        <label className="field form-wide">Description <textarea className="textarea" rows={2} maxLength={300} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
        <label className="field">Technology stack <input className="input" value={form.stack} onChange={(event) => setForm({ ...form, stack: event.target.value })} /></label>
        <label className="field">Status <select className="select" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as ProjectStatus })}><option>Unspecified</option><option>Active</option><option>Paused</option><option>Completed</option></select></label>
        <label className="field form-wide">Repository URL <input className="input" type="url" pattern="https://.*" title="A link that starts with https://" placeholder="https://github.com/owner/repo" value={form.repository} onChange={(event) => setForm({ ...form, repository: event.target.value })} /></label>
        <label className="field">Start date <input className="input" type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} /></label>
        <label className="field">Deadline <input className="input" type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
        <div className="form-actions"><button type="button" className="btn" onClick={closeForm}>Cancel</button><button type="submit" className="btn btn-primary">{configured ? "Save project" : "Apply for session"}</button></div>
        {formError && <p role="alert" className="blocked form-wide text-[11px]">{formError}</p>}
      </form>
    </Modal>
    <Modal open={confirm !== null} title={confirm?.archived ? "Restore project?" : "Archive project?"} description={configured ? "This changes the saved project directory." : "The directory changes for this session only. The repository and source data are unaffected."} onClose={closeConfirm}><div className="modal-content"><p className="secondary text-[12px]">{confirm?.name}</p><div className="form-actions mt-5"><button className="btn" onClick={closeConfirm}>Cancel</button><button className="btn btn-danger" onClick={() => void toggleArchive()}>{confirm?.archived ? <RotateCcw size={14} /> : null}{confirm?.archived ? "Restore" : "Archive"}</button></div></div></Modal>
  </>;
}
