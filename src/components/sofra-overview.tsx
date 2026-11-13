"use client";

import Link from "next/link";
import { ArrowRight, GitPullRequest } from "lucide-react";
import { ActivityList, DeadlineCountdown, EvidenceLegend, MilestoneList, TestSnapshotChart, VerificationStrip } from "./facts";
import { EmptyState, EvidenceTag, Metric, PageHeading, Panel } from "./ui";
import { sofraFacts } from "@/lib/mock-data";

export function SofraOverview() {
  return <>
    <PageHeading eyebrow="Sofra / Project 02" title="Project overview" description="Delivery, verification, and open review evidence in one place." action={<Link className="btn" href="/projects/sofra/reports">View report <ArrowRight size={14} /></Link>} />
    <div className="metrics-strip"><Metric label="Delivery milestone" value="Day 3" note="Implementation complete" tone="success" /><Metric label="Pull request" value="#3" note="Open · unmerged at last report" tone="cyan" /><Metric label="Tests" value="37" note="Passed in each database" tone="success" /><Metric label="CI jobs" value="03" note="Passed in latest report" tone="success" /></div>
    <div className="dashboard-grid"><div className="dashboard-stack">
      <Panel title="Delivery status" subtitle="States are evidence-specific"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="section-caption mb-2">Current known milestone</p><h3 className="text-[16px] font-semibold">Day 3 · authentication and authorization</h3><p className="secondary mt-2 text-[11px]">Implemented; pull request open and not merged at last report.</p></div><EvidenceTag tone="warning">PR OPEN</EvidenceTag></div><div className="mt-5 flex flex-wrap gap-2 border-t border-hairline pt-4"><EvidenceTag tone="success">IMPLEMENTED</EvidenceTag><EvidenceTag>REVIEW UNKNOWN</EvidenceTag><EvidenceTag tone="warning">UNMERGED</EvidenceTag></div></Panel>
      <Panel title="Milestone timeline"><MilestoneList /></Panel>
      <Panel title="Recent evidence"><ActivityList limit={3} /></Panel>
    </div><div className="dashboard-stack">
      <Panel title="Deadline countdown" subtitle={sofraFacts.deadlineLabel}><DeadlineCountdown /><p className="muted mt-3 text-[10px]">Calculated from the stated Europe/Pristina deadline. No project schedule is inferred.</p></Panel>
      <Panel title="Test snapshot"><TestSnapshotChart /></Panel>
      <Panel title="Project progress chart"><EmptyState title="No progress percentage" description="Completion totals and historical task data have not been supplied." compact /></Panel>
    </div></div>
    <div className="mt-4"><Panel title="Verification at a glance"><VerificationStrip /></Panel></div>
    <div className="mt-4"><EvidenceLegend /></div>
    <p className="muted mt-4 flex items-center gap-2 text-[10px]"><GitPullRequest size={13} /> PR #3 review outcome remains unknown. The snapshot does not claim a current GitHub status.</p>
  </>;
}
