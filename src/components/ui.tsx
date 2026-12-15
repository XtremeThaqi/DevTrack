"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, Inbox, X } from "lucide-react";
import { safeExternalHref } from "@/lib/safe-url";

// level 2 for a second section on a merged page, which already has its h1.
export function PageHeading({ title, description, action, level = 1 }: {
  title: string; description?: string; action?: ReactNode; level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return <div className={`page-heading ${level === 2 ? "page-heading-sub" : ""}`}>
    <div><Heading>{title}</Heading>{description && <p className="muted page-subtitle">{description}</p>}</div>
    {action && <div className="page-action">{action}</div>}
  </div>;
}

export function Panel({ title, subtitle, action, children, className = "" }: {
  title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return <section className={`panel ${className}`}>
    {(title || action) && <div className="panel-header"><div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>{action}</div>}
    <div className="panel-body">{children}</div>
  </section>;
}

export function EmptyState({ title, description, compact = false }: {
  title: string; description: string; compact?: boolean;
}) {
  return <div className={`empty-state ${compact ? "empty-compact" : ""}`}>
    <span className="empty-icon" aria-hidden="true"><Inbox size={19} strokeWidth={1.6} /></span>
    <strong>{title}</strong><p>{description}</p>
  </div>;
}

// Grey bars that stand in for content while it loads. Hidden from assistive
// technology: pair them with one role="status" message per page.
export function Skeleton({ width = "100%", height, className = "" }: { width?: string; height?: number; className?: string }) {
  return <span aria-hidden="true" className={`skeleton ${height ? "skeleton-block" : ""} ${className}`} style={{ width, ...(height && { height }) }} />;
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return <div aria-hidden="true">{Array.from({ length: rows }, (_, index) => <div className="skeleton-row" key={index}><Skeleton width={`${52 - index * 9}%`} /><Skeleton width="18%" /></div>)}</div>;
}

export function LoadingStatus({ children }: { children: ReactNode }) {
  return <p role="status" className="sr-only">{children}</p>;
}

export function EvidenceTag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "warning" | "cyan" }) {
  return <span className={`evidence-tag tag-${tone}`}>{children}</span>;
}

// A stat card: a label and a number. note is for the rare number that needs
// a word of context; most cards have none.
export function Metric({ label, value, note, tone }: {
  label: string; value: ReactNode; note?: string; tone?: "success" | "cyan";
}) {
  return <div className="metric"><div className="metric-top"><span>{label}</span></div><strong className={tone ? `metric-${tone}` : ""}>{value}</strong>{note && <small>{note}</small>}</div>;
}

// Opens an http(s) link in a new tab. Any other value (javascript:, data:,
// relative or malformed) is shown as plain text, never as a link.
export function ExternalLink({ href, children }: { href: string | null | undefined; children: ReactNode }) {
  const safe = safeExternalHref(href);
  if (!safe) return <span>{children}</span>;
  return <a className="inline-link" href={safe} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={13} aria-hidden="true" /><span className="sr-only"> (opens in new tab)</span></a>;
}

export function Modal({ open, title, description, onClose, children, className = "" }: {
  open: boolean; title: string; description?: string; onClose: () => void; children: ReactNode; className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>("input:not([type='hidden']),textarea,select") ??
      panel?.querySelector<HTMLElement>("button,[tabindex]"))?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex='-1'])"));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; returnFocus.current?.focus(); };
  }, [open, onClose]);
  if (!open) return null;
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} aria-describedby={description ? "dialog-description" : undefined} className={`modal-panel ${className}`}>
      <div className="modal-header"><div><h2>{title}</h2>{description && <p id="dialog-description">{description}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={17} /></button></div>
      {children}
    </div>
  </div>;
}
