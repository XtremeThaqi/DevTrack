"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { register, requestPasswordReset, signIn, type AuthActionState } from "@/app/auth/actions";

type Mode = "sign-in" | "register" | "reset";
const initial: AuthActionState = {};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn btn-primary mt-1 min-h-10" type="submit" disabled={pending}>{pending ? "Please wait…" : label} <ArrowRight size={14} /></button>;
}

export function AuthPanel({ next = "/", message }: { next?: string; message?: string }) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [showPassword, setShowPassword] = useState(false);
  const [signInState, signInAction] = useActionState(signIn, initial);
  const [registerState, registerAction] = useActionState(register, initial);
  const [resetState, resetAction] = useActionState(requestPasswordReset, initial);
  const state = mode === "sign-in" ? signInState : mode === "register" ? registerState : resetState;
  const action = mode === "sign-in" ? signInAction : mode === "register" ? registerAction : resetAction;
  return <div className="login-screen"><div className="login-card">
    <Link href="/" className="brand"><span className="brand-mark"><Activity size={18} /></span><span>DevTrack</span></Link>
    <div className="mt-11"><p className="eyebrow">Private developer workspace</p><h1 className="text-[27px] font-semibold tracking-[-.04em]">{mode === "sign-in" ? "Sign in" : mode === "register" ? "Create account" : "Reset password"}</h1><p className="secondary mt-2 text-[12px] leading-relaxed">{mode === "reset" ? "We’ll send a recovery link if this address has an account." : "Your projects and delivery evidence, securely in one place."}</p></div>
    <div className="tabs mt-6" role="tablist" aria-label="Account action"><button role="tab" aria-selected={mode === "sign-in"} className={`tab ${mode === "sign-in" ? "tab-active" : ""}`} onClick={() => setMode("sign-in")}>Sign in</button><button role="tab" aria-selected={mode === "register"} className={`tab ${mode === "register" ? "tab-active" : ""}`} onClick={() => setMode("register")}>Register</button><button role="tab" aria-selected={mode === "reset"} className={`tab ${mode === "reset" ? "tab-active" : ""}`} onClick={() => setMode("reset")}>Reset</button></div>
    {message && <p role="alert" className="warning mt-3 text-[11px]">{message}</p>}
    <form key={mode} className="mt-5 grid gap-4" action={action}>
      <input type="hidden" name="next" value={next} />
      <label className="field">Email <input className="input" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
      {mode !== "reset" && <label className="field">Password <span className="relative"><input className="input !pr-12" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={mode === "register" ? 12 : 1} maxLength={128} placeholder={mode === "register" ? "At least 12 characters" : "Your password"} /><button className="password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>}
      <SubmitButton label={mode === "sign-in" ? "Sign in" : mode === "register" ? "Create account" : "Send reset link"} />
    </form>
    {state.error && <p role="alert" className="blocked mt-4 text-[11px]">{state.error}</p>}
    {state.success && <p role="status" className="success mt-4 text-[11px]">{state.success}</p>}
    <p className="muted mt-6 flex items-center gap-1.5 text-[10px]"><LockKeyhole size={13} /> Authentication is handled by the configured Supabase project.</p>
  </div></div>;
}
