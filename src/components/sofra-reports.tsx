"use client";

import { useState } from "react";
import { Download, FileText, MessageCircleQuestion } from "lucide-react";
import { makeReport } from "@/lib/utils";
import { EvidenceTag, PageHeading, Panel } from "./ui";

export function MentorReports({ embedded = false }: { embedded?: boolean }) {
  const [downloaded, setDownloaded] = useState(false);
  const exportReport = () => {
    const report = makeReport(new Date());
    const url = URL.createObjectURL(new Blob([report], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "devtrack-sofra-progress-snapshot.md";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
  };
  return <>
    <PageHeading title="Mentor reports" level={embedded ? 2 : 1} description="Concise, source-aware summaries ready for review." action={<button className="btn btn-primary" onClick={exportReport}><Download size={14} /> Export snapshot</button>} />
    <div className="callout mb-5"><FileText size={16} /><p>The export is generated from the supplied snapshot and includes unknowns. It is a local Markdown file; no report is saved or sent to a service.</p></div>
    {downloaded && <p role="status" className="success mb-4 text-[11px]">Report downloaded locally from the supplied snapshot.</p>}
    <div className="dashboard-grid"><div className="dashboard-stack">
      <Panel title="Day 3 summary" subtitle="Implementation and PR state"><div className="flex flex-wrap gap-2 mb-3"><EvidenceTag tone="success">IMPLEMENTED</EvidenceTag><EvidenceTag tone="warning">PR OPEN</EvidenceTag><EvidenceTag>REVIEW UNKNOWN</EvidenceTag></div><p className="secondary text-[11px] leading-relaxed">Authentication and authorization implemented. PR #3 was open and unmerged at the last report. Commit <code>d55c1fe</code> includes database test-safety fixes.</p></Panel>
      <Panel title="Day 2 summary" subtitle="11 November 2026"><div className="mb-3"><EvidenceTag tone="success">MERGED</EvidenceTag></div><p className="secondary text-[11px]">Day 2 was merged on 11 November 2026. Itemized review notes were not supplied.</p></Panel>
      <Panel title="Verification summary"><p className="secondary text-[11px] leading-relaxed">SQLite: 37 tests passed, 203 assertions. Isolated MariaDB: 37 tests passed, 203 assertions. Latest reported GitHub Actions: three jobs passed.</p></Panel>
    </div><div className="dashboard-stack">
      <Panel title="Review notes"><p className="muted text-[11px] leading-relaxed">No review outcome or mentor comments were supplied for PR #3. The report keeps this state unknown.</p></Panel>
      <Panel title="Outstanding questions"><ul className="rule-list"><li><MessageCircleQuestion size={15} className="cyan" /><div><strong>What is the current review and merge state of PR #3?</strong><p>Last known state: open and unmerged.</p></div></li><li><MessageCircleQuestion size={15} className="cyan" /><div><strong>Which files and endpoints were changed?</strong><p>A verified inventory has not been supplied.</p></div></li><li><MessageCircleQuestion size={15} className="cyan" /><div><strong>What are the CI job names and run timestamps?</strong><p>Only a three-job pass count is known.</p></div></li></ul></Panel>
      <Panel title="Report provenance"><dl className="detail-list"><div className="detail-row"><dt>Source</dt><dd>Supplied project snapshot</dd></div><div className="detail-row"><dt>Live sync</dt><dd>Not connected</dd></div><div className="detail-row"><dt>Output</dt><dd>Markdown download</dd></div></dl></Panel>
    </div></div>
  </>;
}
