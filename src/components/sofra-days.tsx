"use client";

import { useState } from "react";
import { CalendarDays, Check, CircleHelp, GitPullRequest, Search } from "lucide-react";
import { MergeLink } from "./facts";
import { EmptyState, EvidenceTag, PageHeading, Panel } from "./ui";

type Filter = "All" | "Merged" | "Implemented" | "Open PR";

export function DevelopmentDays() {
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const day2 = (filter === "All" || filter === "Merged") && "day 2 merged 11 november 2026".includes(query.toLowerCase());
  const day3 = (filter === "All" || filter === "Implemented" || filter === "Open PR") && "day 3 authentication authorization implemented pull request".includes(query.toLowerCase());
  return <>
    <PageHeading eyebrow="Sofra / Development Days" title="Development days" description="A factual chronology with implementation, review, and merge states kept separate." />
    <div className="toolbar"><label className="sr-only" htmlFor="day-search">Search milestones</label><div className="relative"><Search size={15} className="muted absolute left-3 top-2.5" aria-hidden="true" /><input id="day-search" className="input !pl-9" placeholder="Search milestones" value={query} onChange={(event) => setQuery(event.target.value)} /></div><label className="sr-only" htmlFor="day-filter">Filter milestones</label><select id="day-filter" className="select" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}><option>All</option><option>Merged</option><option>Implemented</option><option>Open PR</option></select></div>
    <div className="dashboard-grid"><div className="dashboard-stack">
      {day3 && <Panel title="Day 3 · authentication and authorization" subtitle="Implementation complete · PR open at last report" action={<EvidenceTag tone="warning">UNMERGED</EvidenceTag>}>
        <div className="flex flex-wrap items-center gap-2 mb-4"><EvidenceTag tone="success">IMPLEMENTED</EvidenceTag><EvidenceTag>REVIEW UNKNOWN</EvidenceTag><EvidenceTag tone="warning">PR #3 OPEN</EvidenceTag></div>
        <p className="secondary text-[11px] leading-relaxed">Authentication and authorization were implemented. PR #3 is open and unmerged in the supplied snapshot. A review outcome was not supplied.</p>
        <details className="mt-4 border-t border-hairline pt-3" open><summary className="cursor-pointer text-[11px] font-semibold">Evidence checklist</summary><ul className="rule-list mt-3"><li><Check size={15} className="success" /><div><strong>Implementation reported complete</strong><p>Authentication and authorization.</p></div></li><li><GitPullRequest size={15} className="warning" /><div><strong>Pull request open</strong><p>PR #3 · not merged at last report.</p></div></li><li><CircleHelp size={15} className="muted" /><div><strong>Review result not supplied</strong><p>No approval or review conclusion is claimed.</p></div></li></ul></details>
        <div className="mt-4 border-t border-hairline pt-3"><MergeLink /></div>
      </Panel>}
      {day2 && <Panel title="Day 2 · merged" subtitle="11 November 2026" action={<EvidenceTag tone="success">MERGED</EvidenceTag>}><p className="secondary text-[11px]">Day 2 was merged on 11 November 2026. Detailed implementation files and review notes were not supplied.</p><details className="mt-4 border-t border-hairline pt-3"><summary className="cursor-pointer text-[11px] font-semibold">Known evidence</summary><p className="muted mt-3 text-[11px]">Merged date: 11 November 2026. No additional itemized checklist was provided.</p></details></Panel>}
      {!day2 && !day3 && <Panel><EmptyState title="No matching milestones" description="Change the search or status filter to see supplied milestones." /></Panel>}
    </div><div className="dashboard-stack">
      <Panel title="Implementation files"><EmptyState title="File inventory unavailable" description="No verified route, controller, model, migration, middleware, or React file list was supplied." compact /></Panel>
      <Panel title="Blockers and open questions"><EmptyState title="No blocker log supplied" description="An unknown blocker state is not treated as clear or resolved." compact /></Panel>
      <Panel title="Schedule" subtitle="Known date only"><div className="flex items-start gap-3"><CalendarDays size={16} className="cyan" /><div><strong className="text-[11px]">Day 2 merge</strong><p className="muted mt-1 text-[10px]">11 November 2026</p></div></div><p className="muted mt-4 border-t border-hairline pt-3 text-[10px]">A specific Day 3 completion date was not supplied.</p></Panel>
    </div></div>
  </>;
}
