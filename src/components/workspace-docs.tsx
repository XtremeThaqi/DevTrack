"use client";

import { Download, Plus } from "lucide-react";
import { isArchitectureDocument } from "@/lib/verification";
import type { Document, ProjectData, Report } from "@/state/project-records";
import { formatDay } from "@/lib/dates";
import { EmptyState, EvidenceTag, Panel } from "./ui";

export function exportReport(report: Report) {
  const file = new Blob([`# ${report.title}\n\n${report.body_markdown}\n`], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${report.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report"}.md`;
  link.click();
  URL.revokeObjectURL(url);
}

const actions = (title: string, onEdit: () => void, onDelete: () => void) => (
  <>
    <button className="btn" onClick={onEdit}>Edit<span className="sr-only"> {title}</span></button>
    <button className="btn" onClick={onDelete}>Delete<span className="sr-only"> {title}</span></button>
  </>
);

// Architecture, API and general documents, then reports. Review and
// verification notes live under Notes.
export function WorkspaceDocs({ data, onNewDocument, onNewReport, onEditDocument, onEditReport, onDeleteDocument, onDeleteReport }: {
  data: ProjectData;
  onNewDocument: () => void;
  onNewReport: () => void;
  onEditDocument: (document: Document) => void;
  onEditReport: (report: Report) => void;
  onDeleteDocument: (document: Document) => void;
  onDeleteReport: (report: Report) => void;
}) {
  const documents = data.project_documents.filter(isArchitectureDocument);
  return (
    <div className="dashboard-stack docs-stack">
      <Panel title="Documents" action={<button className="btn" onClick={onNewDocument}><Plus size={13} aria-hidden="true" /> Add document</button>}>
        {documents.length ? (
          documents.map((item) => (
            <article className="detail-row" key={item.id}>
              <div>
                <h3>{item.title}</h3>
                <EvidenceTag>{item.kind.toUpperCase()}</EvidenceTag>
                <p className="secondary whitespace-pre-wrap text-[12px]">{item.body_markdown}</p>
              </div>
              <div className="flex gap-2">{actions(item.title, () => onEditDocument(item), () => onDeleteDocument(item))}</div>
            </article>
          ))
        ) : (
          <EmptyState title="No documents" description="Add a document to capture decisions or endpoints." />
        )}
      </Panel>
      <Panel title="Reports" action={<button className="btn" onClick={onNewReport}><Plus size={13} aria-hidden="true" /> New report</button>}>
        {data.saved_reports.length ? (
          data.saved_reports.map((item) => (
            <article key={item.id} className="detail-row">
              <div>
                <h3>{item.title}</h3>
                <small className="muted"><time dateTime={item.created_at}>{formatDay(item.created_at)}</time></small>
                <p className="secondary whitespace-pre-wrap text-[12px]">{item.body_markdown}</p>
              </div>
              <div className="flex gap-2">
                <button className="btn" onClick={() => exportReport(item)}>
                  <Download size={13} aria-hidden="true" /> Markdown<span className="sr-only"> download of {item.title}</span>
                </button>
                {actions(item.title, () => onEditReport(item), () => onDeleteReport(item))}
              </div>
            </article>
          ))
        ) : (
          <EmptyState title="No reports" description="Write a report from your project facts and notes." />
        )}
      </Panel>
    </div>
  );
}
