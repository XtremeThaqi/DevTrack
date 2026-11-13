"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Activity, LockKeyhole } from "lucide-react";
import { updatePassword, type AuthActionState } from "@/app/auth/actions";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button className="btn btn-primary min-h-10" disabled={pending}>{pending ? "Updating…" : "Update password"}</button>;
}

export default function UpdatePasswordPage() {
  const [state, action] = useActionState(updatePassword, {} as AuthActionState);
  return <div className="login-screen"><div className="login-card">
    <Link href="/" className="brand"><span className="brand-mark"><Activity size={18} /></span>DevTrack</Link>
    <div className="mt-10"><p className="eyebrow">Account recovery</p><h1 className="text-[27px] font-semibold tracking-[-.04em]">Choose a new password</h1><p className="secondary mt-2 text-[12px]">Your recovery link must establish an authenticated session first.</p></div>
    {!isSupabaseConfigured() ? <p className="callout mt-6">Supabase is not configured. Password recovery is unavailable in this preview.</p> :
      <form className="mt-6 grid gap-4" action={action}><label className="field">New password <input className="input" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required placeholder="At least 12 characters" /></label><SubmitButton /></form>}
    {state.error && <p role="alert" className="blocked mt-4 text-[11px]">{state.error}</p>}
    {state.success && <p role="status" className="success mt-4 text-[11px]">{state.success}</p>}
    <Link href="/login" className="inline-link mt-6"><LockKeyhole size={13} /> Back to sign in</Link>
  </div></div>;
}
