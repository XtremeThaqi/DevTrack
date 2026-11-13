"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, GitMerge, ShieldCheck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { knownActivity, sofraFacts } from "@/lib/mock-data";
import { formatCountdown } from "@/lib/utils";
import { EvidenceTag, ExternalLink, Panel } from "./ui";

export function SnapshotNotice() {
  return <p className="snapshot-banner"><AlertCircle size={14} aria-hidden="true" /> Supplied snapshot · no live GitHub connection. Repository, PR and CI states may have changed.</p>;
}

export function DeadlineCountdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  return <span className="countdown" aria-label={now === null ? "Calculating deadline countdown" : formatCountdown(now)}>
    {now === null ? "Calculating…" : formatCountdown(now)}
  </span>;
}

export function ActivityList({ limit = 4 }: { limit?: number }) {
  return <ol className="rule-list">{knownActivity.slice(0, limit).map((event) => <li key={event.id}><span className={`timeline-dot ${event.id === "day3" ? "open" : ""}`} aria-hidden="true" /><div><strong>{event.title}</strong><p>{event.detail}</p></div>{event.date && <time dateTime={event.date}>11 NOV</time>}</li>)}</ol>;
}

export function SofraSpotlight() {
  return <Panel title="Project spotlight" subtitle="One populated workspace" action={<Link className="inline-link" href="/projects/sofra">Open project <ArrowRight size={13} /></Link>}>
    <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><div className="project-monogram">S</div><div><h3 className="text-[14px] font-semibold leading-tight">Sofra / Project 02</h3><p className="muted mt-1 text-[11px]">{sofraFacts.repository}</p><div className="mt-3 flex flex-wrap gap-1.5"><EvidenceTag tone="success">DAY 2 MERGED</EvidenceTag><EvidenceTag tone="warning">PR #3 OPEN</EvidenceTag><EvidenceTag>REVIEW UNKNOWN</EvidenceTag></div></div></div><ExternalLink href={`https://github.com/${sofraFacts.repository}`}>Repository</ExternalLink></div>
    <div className="mt-5 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-2"><div><p className="section-caption mb-2">Deadline</p><DeadlineCountdown /><p className="muted mt-2 text-[10px]">{sofraFacts.deadlineLabel}</p></div><div><p className="section-caption mb-2">Latest reported CI</p><p className="success text-[16px] font-semibold">3 jobs passed</p><p className="muted mt-2 text-[10px]">Names and run time unavailable</p></div></div>
  </Panel>;
}

const testRows = [
  { database: "SQLite", tests: 37 },
  { database: "MariaDB", tests: 37 },
];

export function TestSnapshotChart() {
  return <div><div className="chart-wrap" role="img" aria-label="SQLite: 37 passed tests; isolated MariaDB: 37 passed tests. Both have 203 assertions.">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={testRows} layout="vertical" margin={{ top: 8, right: 26, bottom: 8, left: 9 }}>
        <CartesianGrid horizontal={false} stroke="#263132" />
        <XAxis type="number" domain={[0, 40]} tick={{ fill: "#72847e", fontSize: 10 }} tickLine={false} axisLine={false} />
        <YAxis dataKey="database" type="category" width={67} tick={{ fill: "#a9b8b3", fontSize: 10 }} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: "#202a2b" }} contentStyle={{ background: "#192122", border: "1px solid #344344", color: "#edf3f1", fontSize: 11 }} formatter={(value) => [`${value} passed tests`, "Reported"]} />
        <Bar dataKey="tests" fill="#65c5d1" radius={[0, 3, 3, 0]} barSize={17} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  </div><p className="chart-note">Exact reported snapshot, not a trend. SQLite and isolated MariaDB each passed 37 tests and 203 assertions.</p></div>;
}

export function MilestoneList() {
  return <ol className="rule-list">
    <li><span className="timeline-dot" aria-hidden="true" /><div><strong>Day 2 · merged</strong><p>Delivery merged on 11 November 2026.</p></div><EvidenceTag tone="success">MERGED</EvidenceTag></li>
    <li><span className="timeline-dot open" aria-hidden="true" /><div><strong>Day 3 · implementation complete</strong><p>Authentication and authorization implemented. PR #3 remains open and unmerged at last report.</p></div><EvidenceTag tone="warning">OPEN PR</EvidenceTag></li>
    <li><span className="timeline-dot open" aria-hidden="true" /><div><strong>Deadline</strong><p>{sofraFacts.deadlineLabel}</p></div><EvidenceTag>STATED DATE</EvidenceTag></li>
  </ol>;
}

export function VerificationStrip() {
  return <div className="status-grid"><div className="status-cell"><span>SQLite</span><strong className="success">37 passed</strong><span>203 assertions</span></div><div className="status-cell"><span>Isolated MariaDB</span><strong className="success">37 passed</strong><span>203 assertions</span></div><div className="status-cell"><span>GitHub Actions</span><strong className="success">3 jobs passed</strong><span>Latest reported snapshot</span></div></div>;
}

export function EvidenceLegend() {
  return <div className="callout"><ShieldCheck size={16} aria-hidden="true" /><p><strong>Evidence language:</strong> Implemented means code exists; verified means checks passed; reviewed means review evidence exists; merged means integrated. These states are shown separately.</p></div>;
}

export function MergeLink() {
  return <ExternalLink href="https://github.com/XtremeThaqi/praktika-p2-thaqi/pull/3">PR #3</ExternalLink>;
}

export function MergeIcon() { return <GitMerge size={16} className="success" aria-hidden="true" />; }
