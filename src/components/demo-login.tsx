"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";

export default function DemoLogin() {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setMessage("Sign-in is unavailable in Phase 1. No credentials were sent or stored. Use Explore preview.");
  };
  return <div className="login-screen"><div className="login-card"><Link href="/" className="brand"><span className="brand-mark"><Activity size={18} /></span><span>DevTrack</span></Link><div className="mt-11"><p className="eyebrow">Private developer workspace</p><h1 className="text-[27px] font-semibold tracking-[-.04em]">Sign in</h1><p className="secondary mt-2 text-[12px] leading-relaxed">Your project delivery workspace, in one calm view.</p></div>
    <div className="callout mt-7"><LockKeyhole size={16} /><p>Frontend preview only. Authentication is not connected; do not enter a real password.</p></div>
    <form className="mt-6 grid gap-4" onSubmit={submit}><label className="field">Email <input className="input" type="email" autoComplete="off" required placeholder="you@example.com" /></label><label className="field">Password <span className="relative"><input className="input !pr-12" type={showPassword ? "text" : "password"} autoComplete="off" required minLength={1} placeholder="Preview field only" /><button className="password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label><button className="btn btn-primary mt-1 min-h-10" type="submit">Preview sign-in state <ArrowRight size={14} /></button></form>
    {message && <p className="warning mt-4 text-[11px] leading-relaxed" role="status">{message}</p>}
    <div className="mt-6 border-t border-hairline pt-5"><Link href="/" className="btn w-full min-h-10">Explore preview</Link></div><p className="muted mt-6 text-center text-[10px]">No real account · no stored credentials · no live sync</p>
  </div></div>;
}
