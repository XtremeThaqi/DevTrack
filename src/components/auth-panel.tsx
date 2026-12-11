"use client";

import { useActionState, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  PlayCircle,
} from "lucide-react";
import {
  register,
  requestPasswordReset,
  signIn,
  signInDemo,
  type AuthActionState,
} from "@/app/auth/actions";

type Mode = "sign-in" | "register" | "reset";
const initial: AuthActionState = {};
const tabOrder: Mode[] = ["sign-in", "register", "reset"];
const tabLabels: Record<Mode, string> = {
  "sign-in": "Sign in",
  register: "Register",
  reset: "Reset",
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      className="btn btn-primary mt-1 min-h-10"
      type="submit"
      disabled={pending}
    >
      {pending ? "Please wait…" : label} <ArrowRight size={14} />
    </button>
  );
}

function DemoButton() {
  const { pending } = useFormStatus();
  return (
    <button
      className="btn mt-3 min-h-10 w-full"
      type="submit"
      disabled={pending}
      aria-describedby="demo-note"
    >
      <PlayCircle size={15} aria-hidden="true" />
      {pending ? "Opening the demo…" : "Try the demo"}
    </button>
  );
}

export function AuthPanel({
  next = "/",
  message,
  demoAvailable = false,
}: {
  next?: string;
  message?: string;
  demoAvailable?: boolean;
}) {
  const [demoState, demoAction] = useActionState(signInDemo, initial);
  const [mode, setMode] = useState<Mode>("sign-in");
  const [showPassword, setShowPassword] = useState(false);
  const [signInState, signInAction] = useActionState(signIn, initial);
  const [registerState, registerAction] = useActionState(register, initial);
  const [resetState, resetAction] = useActionState(
    requestPasswordReset,
    initial,
  );
  const state =
    mode === "sign-in"
      ? signInState
      : mode === "register"
        ? registerState
        : resetState;
  const action =
    mode === "sign-in"
      ? signInAction
      : mode === "register"
        ? registerAction
        : resetAction;
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = tabOrder.indexOf(mode);
    let nextIndex: number;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabOrder.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + tabOrder.length) % tabOrder.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabOrder.length - 1;
    else return;
    event.preventDefault();
    setMode(tabOrder[nextIndex]);
    const tabs =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        '[role="tab"]',
      );
    tabs?.[nextIndex]?.focus();
  };
  return (
    <div className="login-screen">
      <div className="login-card">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <Activity size={18} />
          </span>
          <span>DevTrack</span>
        </Link>
        <div className="mt-11">
          <p className="eyebrow">Private developer workspace</p>
          <h1 className="text-[27px] font-semibold tracking-[-.04em]">
            {mode === "sign-in"
              ? "Sign in"
              : mode === "register"
                ? "Create account"
                : "Reset password"}
          </h1>
          <p className="secondary mt-2 text-[12px] leading-relaxed">
            {mode === "reset"
              ? "We’ll send a recovery link if this address has an account."
              : "Your projects and delivery evidence, securely in one place."}
          </p>
        </div>
        <div className="tabs mt-6" role="tablist" aria-label="Account action">
          {tabOrder.map((tabMode) => (
            <button
              key={tabMode}
              id={`account-tab-${tabMode}`}
              type="button"
              role="tab"
              aria-controls="account-panel"
              aria-selected={mode === tabMode}
              tabIndex={mode === tabMode ? 0 : -1}
              className={`tab ${mode === tabMode ? "tab-active" : ""}`}
              onClick={() => setMode(tabMode)}
              onKeyDown={handleTabKeyDown}
            >
              {tabLabels[tabMode]}
            </button>
          ))}
        </div>
        {message && (
          <p role="alert" className="warning mt-3 text-[11px]">
            {message}
          </p>
        )}
        <div
          id="account-panel"
          role="tabpanel"
          aria-labelledby={`account-tab-${mode}`}
        >
          <form key={mode} className="mt-5 grid gap-4" action={action}>
            <input type="hidden" name="next" value={next} />
            <label className="field">
              Email{" "}
              <input
                className="input"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
            {mode !== "reset" && (
              <label className="field">
                Password{" "}
                <span className="relative">
                  <input
                    className="input !pr-12"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "register" ? "new-password" : "current-password"
                    }
                    required
                    minLength={mode === "register" ? 12 : 1}
                    maxLength={128}
                    placeholder={
                      mode === "register"
                        ? "At least 12 characters"
                        : "Your password"
                    }
                  />
                  <button
                    className="password-toggle"
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>
            )}
            <SubmitButton
              label={
                mode === "sign-in"
                  ? "Sign in"
                  : mode === "register"
                    ? "Create account"
                    : "Send reset link"
              }
            />
          </form>
        </div>
        {state.error && (
          <p role="alert" className="blocked mt-4 text-[11px]">
            {state.error}
          </p>
        )}
        {state.success && (
          <p role="status" className="success mt-4 text-[11px]">
            {state.success}
          </p>
        )}
        {demoAvailable && (
          <div className="mt-6 border-t border-hairline pt-5">
            <form action={demoAction}>
              <DemoButton />
            </form>
            <p
              id="demo-note"
              className="muted mt-2 text-[10.5px] leading-relaxed"
            >
              Opens a shared sample workspace without an account. Other visitors
              see your changes, and the sample data resets every hour.
            </p>
            {demoState.error && (
              <p role="alert" className="blocked mt-2 text-[11px]">
                {demoState.error}
              </p>
            )}
          </div>
        )}
        <p className="muted mt-6 flex items-center gap-1.5 text-[10px]">
          <LockKeyhole size={13} /> Authentication is handled by the configured
          Supabase project.
        </p>
      </div>
    </div>
  );
}
