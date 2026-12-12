"use client";

import { boardColumns } from "@/lib/mock-data";
import { LoadingStatus, Panel, Skeleton, SkeletonRows } from "./ui";

// Placeholder for a project section while its saved records load. It mirrors
// the section's layout so the page doesn't jump when the data arrives, and
// never shows empty-state text.
export function SectionSkeleton({ section }: { section: string }) {
  if (section === "overview") {
    return <div aria-hidden="true">
      <div className="metrics-strip">{[0, 1, 2, 3].map((index) => <div className="metric" key={index}><Skeleton width="45%" /><Skeleton width="38px" height={26} /><Skeleton width="55%" /></div>)}</div>
      <div className="dashboard-grid">
        <div className="dashboard-stack"><Panel title="Task status distribution"><Skeleton height={220} /></Panel></div>
        <div className="dashboard-stack"><Panel title="Milestones"><SkeletonRows rows={3} /></Panel></div>
      </div>
      <Panel title="Activity timeline" className="mt-5"><SkeletonRows rows={5} /></Panel>
    </div>;
  }
  if (section === "board") {
    return <div aria-hidden="true">
      <Skeleton width="208px" height={36} className="mb-4" />
      <div className="kanban-scroll"><div className="kanban">{boardColumns.map((column, index) => <section className="kanban-column" key={column}>
        <h2 className="kanban-heading">{column}<Skeleton width="10px" /></h2>
        {Array.from({ length: index % 2 ? 1 : 2 }, (_, card) => <div className="kanban-card" key={card}><Skeleton width="80%" height={12} /><Skeleton width="95%" /><Skeleton width="60%" /><Skeleton height={31} className="mt-3" /></div>)}
      </section>)}</div></div>
    </div>;
  }
  return <div aria-hidden="true"><Panel><SkeletonRows rows={4} /></Panel></div>;
}

// Placeholder for a whole project page while the project list loads.
export function ProjectSkeleton({ section }: { section: string }) {
  return <>
    <LoadingStatus>Loading project…</LoadingStatus>
    <div className="page-heading" aria-hidden="true"><div className="w-full"><Skeleton width="140px" /><Skeleton width="220px" height={32} /><Skeleton width="160px" /></div></div>
    <div className="tabs" aria-hidden="true">{[86, 120, 76, 110, 72, 96].map((width) => <Skeleton key={width} width={`${width}px`} height={34} />)}</div>
    <SectionSkeleton section={section} />
  </>;
}
