"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CircleHelp, Github, LockKeyhole, Save, Settings2 } from "lucide-react";
import { EvidenceTag, PageHeading, Panel } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SavedSettings } from "@/components/saved-settings";

export default function SettingsPage() {
  const configured = isSupabaseConfigured();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [message, setMessage] = useState("");
  // Session-only preview. With an account, SavedSettings and the shared
  // provider own these classes, so this must not touch them.
  useEffect(() => {
    if (configured) return;
    document.body.classList.toggle("density-comfortable", density === "comfortable");
    document.body.classList.toggle("motion-off", reducedMotion);
    return () => { document.body.classList.remove("density-comfortable", "motion-off"); };
  }, [configured, density, reducedMotion]);
  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("Profile preview applied for this session only. No account was updated.");
  };
  if (configured) return <SavedSettings />;
  return <>
    <PageHeading eyebrow="DevTrack / Account" title="Settings" description="Adjust the local interface preview and inspect connection states." />
    <div className="callout mb-5"><Settings2 size={16} /><p>Settings are held in memory for this session. No account, browser storage, or external service is updated.</p></div>
    {message && <p role="status" className="success mb-4 text-[11px]">{message}</p>}
    <div className="dashboard-grid"><div className="dashboard-stack">
      <Panel title="Profile" subtitle="Session preview only"><form className="form-grid" onSubmit={saveProfile}><label className="field form-wide">Display name <input className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Your name" /></label><label className="field form-wide">Email <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label><div className="form-actions"><button className="btn" type="submit"><Save size={14} /> Apply for session</button></div></form></Panel>
      <Panel title="Appearance" subtitle="Changes apply immediately"><div className="form-grid"><label className="field form-wide">Information density <select className="select" value={density} onChange={(event) => setDensity(event.target.value as "compact" | "comfortable")}><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></label><label className="field form-wide flex items-center gap-3"><input type="checkbox" checked={reducedMotion} onChange={(event) => setReducedMotion(event.target.checked)} /> Reduce nonessential motion</label></div><p className="muted mt-4 text-[10px]">System reduced-motion preference is respected automatically.</p></Panel>
    </div><div className="dashboard-stack">
      <Panel title="GitHub connection" action={<EvidenceTag>DISCONNECTED</EvidenceTag>}><div className="flex items-start gap-3"><Github size={18} className="muted" /><p className="secondary text-[11px] leading-relaxed">No GitHub account or repository synchronization is connected. The supplied Sofra facts are a static snapshot.</p></div><button className="btn mt-4" disabled title="Available after a secure backend and authentication are implemented">Connect GitHub · Phase 2</button></Panel>
      <Panel title="Synchronization" action={<EvidenceTag>UNAVAILABLE</EvidenceTag>}><p className="secondary text-[11px]">Automatic refresh, webhooks, and scheduled imports are not part of Phase 1.</p><p className="muted mt-3 text-[10px]">Last sync: never</p></Panel>
      <Panel title="Account security" action={<LockKeyhole size={15} className="muted" />}><p className="secondary text-[11px]">No account exists in this frontend foundation. Authentication, sessions, recovery, and authorization require backend work.</p></Panel>
      <p className="muted flex items-center gap-1.5 text-[10px]"><CircleHelp size={13} /> These connection states are deliberate, not errors.</p>
    </div></div>
  </>;
}
