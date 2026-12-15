"use client";

import { CheckCircle2, CircleHelp, GitCommitHorizontal, ShieldCheck } from "lucide-react";
import { TestSnapshotChart, VerificationStrip } from "./facts";
import { EmptyState, EvidenceTag, PageHeading, Panel } from "./ui";

export function TestsCi({ embedded = false }: { embedded?: boolean }) {
  return <>
    <PageHeading title="Tests & CI" level={embedded ? 2 : 1} description="Reported test results, CI status, and the limits of available evidence." action={<EvidenceTag tone="success">REPORTED PASS</EvidenceTag>} />
    <div className="metrics-strip"><div className="metric"><div className="metric-top"><span>SQLite tests</span><CheckCircle2 size={13} /></div><strong className="metric-success">37</strong><small>203 assertions · passed</small></div><div className="metric"><div className="metric-top"><span>Isolated MariaDB tests</span><CheckCircle2 size={13} /></div><strong className="metric-success">37</strong><small>203 assertions · passed</small></div><div className="metric"><div className="metric-top"><span>GitHub Actions</span><CheckCircle2 size={13} /></div><strong className="metric-success">03</strong><small>Jobs passed · latest report</small></div><div className="metric"><div className="metric-top"><span>Coverage</span><CircleHelp size={13} /></div><strong>—</strong><small>No percentage supplied</small></div></div>
    <div className="dashboard-grid"><div className="dashboard-stack">
      <Panel title="Cross-database verification" subtitle="Two reported environments"><TestSnapshotChart /></Panel>
      <Panel title="Verification evidence"><VerificationStrip /><div className="mt-5 flex gap-2 border-t border-hairline pt-4"><GitCommitHorizontal size={15} className="cyan" /><p className="secondary text-[11px]">Commit <code>d55c1fe</code> includes database test-safety fixes.</p></div></Panel>
      <Panel title="Assertions and regression"><div className="callout"><ShieldCheck size={16} /><p>203 assertions passed in each reported database run. Assertion names and regression case inventory were not supplied.</p></div></Panel>
    </div><div className="dashboard-stack">
      <Panel title="CI health" subtitle="Latest reported GitHub Actions"><div className="flex items-center gap-2"><CheckCircle2 size={19} className="success" /><strong className="text-[14px]">Three jobs passed</strong></div><p className="muted mt-3 text-[10px]">Job names, run ID, timestamp, and current state unavailable. This is a historical snapshot.</p></Panel>
      <Panel title="Command history"><EmptyState title="No command log supplied" description="Exact local or CI test commands were not included in the snapshot." compact /></Panel>
      <Panel title="Run history"><EmptyState title="No time series available" description="Only the latest reported result is known; no historical trend is plotted." compact /></Panel>
    </div></div>
  </>;
}
