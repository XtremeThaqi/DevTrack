"use client";

import { useState } from "react";
import { Code2, Database, Route, Search } from "lucide-react";
import { EmptyState, PageHeading, Panel } from "./ui";

const tabs = ["Endpoints", "Laravel", "React integration", "Decisions"] as const;
const laravelAreas = ["Routes", "Controllers", "Models", "Migrations", "Middleware"] as const;

export function Architecture() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Endpoints");
  const [area, setArea] = useState<(typeof laravelAreas)[number]>("Routes");
  const [query, setQuery] = useState("");
  return <>
    <PageHeading eyebrow="Sofra / System map" title="API & architecture" description="An explorer shell ready for verified routes, files, and decisions." />
    <div className="callout mb-5"><Code2 size={16} /><p>Day 3 authentication and authorization implementation is known. No endpoint names, file inventory, request schemas, or architecture decisions were supplied, so this explorer does not invent them.</p></div>
    <div className="tabs" role="tablist" aria-label="Architecture sections">{tabs.map((item) => <button role="tab" aria-selected={tab === item} className={`tab ${tab === item ? "tab-active" : ""}`} key={item} onClick={() => setTab(item)}>{item}</button>)}</div>
    {tab === "Endpoints" && <div className="dashboard-grid"><Panel title="Endpoint explorer" subtitle="Search becomes useful when an inventory is imported"><label className="sr-only" htmlFor="endpoint-search">Search endpoints</label><div className="relative"><Search size={15} className="muted absolute left-3 top-2.5" /><input id="endpoint-search" className="input !pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search endpoints" /></div><EmptyState title={query ? "No endpoint data to search" : "Endpoint inventory unavailable"} description="No verified route names, methods, paths, or response shapes were supplied." /></Panel><Panel title="Request details"><EmptyState title="Select an endpoint" description="Endpoint documentation will appear here after verified data is added." /></Panel></div>}
    {tab === "Laravel" && <div className="dashboard-grid"><Panel title="Laravel structure" subtitle="Select an inventory group"><div className="tabs" role="tablist" aria-label="Laravel inventory">{laravelAreas.map((item) => <button role="tab" aria-selected={area === item} className={`tab ${area === item ? "tab-active" : ""}`} key={item} onClick={() => setArea(item)}>{item}</button>)}</div><EmptyState title={`${area} inventory unavailable`} description={`No verified ${area.toLowerCase()} files or symbols were supplied.`} /></Panel><Panel title="Known context"><div className="flex items-start gap-3"><Database size={16} className="cyan" /><p className="secondary text-[11px] leading-relaxed">The known stack includes Laravel and React. Database test-safety fixes are included in commit <code>d55c1fe</code>. No file paths are asserted.</p></div></Panel></div>}
    {tab === "React integration" && <Panel title="Integration tasks"><EmptyState title="Task inventory unavailable" description="No verified React integration task list or component map was supplied." /></Panel>}
    {tab === "Decisions" && <Panel title="Architecture decisions"><EmptyState title="No decision log supplied" description="Design rationale and tradeoffs will appear here when recorded with sources." /></Panel>}
    <p className="muted mt-4 flex items-center gap-1.5 text-[10px]"><Route size={13} /> Search and tabs are functional; inventory is intentionally empty.</p>
  </>;
}
