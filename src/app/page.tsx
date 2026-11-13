"use client";

import Link from "next/link";
import { ArrowRight, Activity, CircleHelp } from "lucide-react";
import { ActivityList, MilestoneList, SnapshotNotice, SofraSpotlight, TestSnapshotChart } from "@/components/facts";
import { EmptyState, Metric, PageHeading, Panel } from "@/components/ui";
import { useDemo } from "@/state/demo-context";
import { SavedHome } from "@/components/saved-home";

export default function HomePage() {
  const { projects, configured } = useDemo();
  if (configured) return <SavedHome />;
  const sessionCount = projects.filter((project) => project.kind === "session" && !project.archived).length;
  return <>
    <PageHeading eyebrow="DevTrack / Home" title="Development, at a glance" description="A focused view across your project work." action={<Link className="btn" href="/projects">Browse projects <ArrowRight size={14} /></Link>} />
    <SnapshotNotice />
    <div className="metrics-strip"><Metric label="Populated projects" value="01" note="Sofra · examples excluded" tone="success" /><Metric label="Active projects" value="—" note="Status not supplied" /><Metric label="Completed projects" value="—" note="Status not supplied" /><Metric label="Outstanding tasks" value="—" note="No task inventory imported" /></div>
    {sessionCount > 0 && <p className="muted mb-4 text-[11px]">{sessionCount} session project{sessionCount === 1 ? "" : "s"} added locally. They are excluded from factual totals and disappear on reload.</p>}
    <div className="dashboard-grid"><div className="dashboard-stack">
      <SofraSpotlight />
      <Panel title="Milestone timeline" subtitle="Categorical delivery states"><MilestoneList /></Panel>
      <Panel title="Development activity" subtitle="Only supplied events are listed"><ActivityList /></Panel>
    </div><div className="dashboard-stack">
      <Panel title="Verification snapshot" subtitle="Reported results, not live telemetry"><TestSnapshotChart /></Panel>
      <Panel title="Task completion trend"><EmptyState title="No trend to plot" description="Task history and counts have not been imported." compact /></Panel>
      <Panel title="Personal productivity"><EmptyState title="History unavailable" description="Real activity history is required before personal insights can be calculated." compact /></Panel>
      <Panel title="Contribution heatmap" action={<Activity size={15} className="muted" aria-hidden="true" />}><EmptyState title="No dated series" description="Commit timestamps and activity series were not supplied." compact /></Panel>
    </div></div>
    <p className="muted mt-5 flex items-center gap-1.5 text-[10px]"><CircleHelp size={13} /> The snapshot is intentionally sparse where evidence is unavailable.</p>
  </>;
}
