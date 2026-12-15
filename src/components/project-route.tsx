"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleHelp } from "lucide-react";
import { useDemo } from "@/state/demo-context";
import { formatDeadline } from "@/lib/utils";
import { findProjectSection, type NoteFilter } from "@/lib/project-sections";
import { EvidenceTag, EmptyState, PageHeading, Panel } from "./ui";
import { SnapshotNotice } from "./facts";
import { SofraOverview } from "./sofra-overview";
import { DevelopmentDays } from "./sofra-days";
import { TaskBoard } from "./sofra-board";
import { Architecture } from "./sofra-architecture";
import { TestsCi } from "./sofra-tests";
import { MentorReports } from "./sofra-reports";
import { SavedWorkspace } from "./saved-workspace";
import { ProjectSkeleton } from "./workspace-skeleton";
import { useProjectRecords } from "@/state/project-records";

export function ProjectRoute({ projectId, section, extraSegments, noteFilter }: {
  projectId: string; section: string; extraSegments: string[]; noteFilter: NoteFilter;
}) {
  const { projects, configured, loading, error, refresh } = useDemo();
  // Started now, alongside the project list, not after it.
  const records = useProjectRecords(configured ? projectId : null);
  const project = projects.find((item) => item.id === projectId);
  const selected = findProjectSection(section);
  if (loading) return <ProjectSkeleton section={section} />;
  if (error) return <div role="alert" className="blocked">{error} <button className="btn" onClick={() => void refresh()}>Retry</button></div>;
  if (!project || !selected || extraSegments.length) return <div><PageHeading title="Page unavailable" description="This project or section does not exist in your workspace." /><Link className="btn" href="/projects"><ArrowLeft size={14} /> Back to projects</Link></div>;
  // Keyed so another project starts from placeholders, not this one's records.
  if (configured) return <SavedWorkspace key={project.id} project={project} records={records} section={selected.key} noteFilter={noteFilter} />;
  if (project.id === "sofra") {
    return <>
      <SnapshotNotice />
      {section === "overview" && <SofraOverview />}
      {section === "board" && <TaskBoard />}
      {section === "notes" && <><DevelopmentDays /><TestsCi embedded /></>}
      {section === "docs" && <><Architecture /><MentorReports embedded /></>}
    </>;
  }
  return <>
    <PageHeading title={selected.key === "overview" ? project.name : selected.label} description={project.kind === "example" ? "Example project · source data not imported." : "Session project · no data source connected."} action={<EvidenceTag tone={project.kind === "example" ? "neutral" : "cyan"}>{project.kind === "example" ? "EXAMPLE" : "SESSION ONLY"}</EvidenceTag>} />
    <div className="callout mb-5"><CircleHelp size={16} /><p>This workspace has no imported repository, tasks, tests, or reports. Sections remain available as a template; the project details below come only from the local session or supplied example label.</p></div>
    <div className="dashboard-grid"><Panel title={selected.label} subtitle="No source data"><EmptyState title={`${selected.label} data unavailable`} description={`No ${selected.label.toLocaleLowerCase()} information has been imported for this project.`} /></Panel><Panel title="Project details"><dl className="detail-list">{[
      ["Status", project.status],
      ["Repository", project.repository || "Not supplied"],
      ["Stack", project.stack || "Not supplied"],
      ["Start date", project.startDate || "Not supplied"],
      ["Deadline", formatDeadline(project.deadline) ?? "Not supplied"],
    ].map(([label, value]) => <div className="detail-row" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><Link className="inline-link mt-5" href="/projects">Manage in directory <ArrowRight size={13} /></Link></Panel></div>
  </>;
}
