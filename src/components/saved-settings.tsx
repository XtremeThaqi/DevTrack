"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Github, Save, Settings2 } from "lucide-react";
import { dataRequest } from "@/lib/data-client";
import { toPreferencesUpdate, type Preferences } from "@/lib/preferences";
import { useDemo } from "@/state/demo-context";
import { EvidenceTag, PageHeading, Panel } from "./ui";

type Profile = { display_name: string };
const defaults: Preferences = {
  density: "compact",
  reduce_motion: false,
  time_zone: "Europe/Pristina",
};
export function SavedSettings() {
  const { projects, refresh, setAppearance, account } = useDemo();
  // The last saved values: the live preview falls back to them on leaving.
  const saved = useRef<Preferences>(defaults);
  const [name, setName] = useState("");
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      dataRequest<Profile | null>("profiles"),
      dataRequest<Preferences | null>("user_preferences"),
    ])
      .then(([profile, prefs]) => {
        if (active) {
          setName(profile?.display_name ?? "");
          setPreferences(prefs ?? defaults);
          saved.current = prefs ?? defaults;
          setLoading(false);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Settings unavailable.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!loading) setAppearance(preferences);
  }, [loading, preferences, setAppearance]);
  useEffect(() => () => setAppearance(saved.current), [setAppearance]);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await Promise.all([
        dataRequest("profiles", "PATCH", { display_name: name }),
        dataRequest(
          "user_preferences",
          "PATCH",
          toPreferencesUpdate(preferences),
        ),
      ]);
      saved.current = preferences;
      setMessage("Settings saved to your account.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Settings could not be saved.",
      );
    }
  };
  const addSofra = async () => {
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/seed-sofra", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Import failed.");
      await refresh();
      setMessage("Sofra snapshot added to your account.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    }
  };
  return (
    <>
      <PageHeading
       
        title="Settings"
        description="Personal preferences and account data."
      />
      {loading && (
        <p role="status" className="muted mb-4">
          Loading settings…
        </p>
      )}
      {error && (
        <p role="alert" className="blocked mb-4">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="success mb-4">
          {message}
        </p>
      )}
      <div className="dashboard-grid">
        <div className="dashboard-stack">
          <Panel title="Profile & appearance">
            <form className="form-grid" onSubmit={(event) => void save(event)}>
              <label className="field form-wide">
                Display name{" "}
                <input
                  className="input"
                  maxLength={80}
                  disabled={loading}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="field">
                Information density{" "}
                <select
                  className="select"
                  disabled={loading}
                  value={preferences.density}
                  onChange={(event) =>
                    setPreferences({
                      ...preferences,
                      density: event.target.value as Preferences["density"],
                    })
                  }
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                </select>
              </label>
              <label className="field">
                Time zone{" "}
                <input
                  className="input"
                  maxLength={64}
                  disabled={loading}
                  value={preferences.time_zone}
                  onChange={(event) =>
                    setPreferences({
                      ...preferences,
                      time_zone: event.target.value,
                    })
                  }
                />
              </label>
              <label className="form-wide secondary flex items-center gap-3 text-[11px]">
                <input
                  type="checkbox"
                  disabled={loading}
                  checked={preferences.reduce_motion}
                  onChange={(event) =>
                    setPreferences({
                      ...preferences,
                      reduce_motion: event.target.checked,
                    })
                  }
                />{" "}
                Reduce nonessential motion
              </label>
              <div className="form-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={loading}
                >
                  <Save size={14} /> Save settings
                </button>
              </div>
            </form>
          </Panel>
          {account.sofraImport && (
            <Panel
              title="Optional Sofra snapshot"
              subtitle="Only added when you choose"
            >
              <p className="secondary text-[12px]">
                Imports the supplied Day 2, Day 3, test and deadline facts after
                the optional database helper is installed. It does not connect
                to GitHub.
              </p>
              <button
                className="btn mt-4"
                onClick={() => void addSofra()}
                disabled={projects.some(
                  (project) => project.kind === "populated",
                )}
              >
                {projects.some((project) => project.kind === "populated")
                  ? "Sofra already added"
                  : "Add Sofra snapshot"}
              </button>
            </Panel>
          )}
        </div>
        <div className="dashboard-stack">
          {/* Only when the server can read GitHub; otherwise there is
              nothing to connect, so nothing is shown. */}
          {account.github && (
            <Panel title="GitHub" action={<EvidenceTag>READ-ONLY</EvidenceTag>}>
              <div className="flex gap-3">
                <Github size={18} className="muted" aria-hidden="true" />
                <p className="secondary text-[12px]">
                  For a project with a github.com repository link, its Overview
                  shows recent pull requests, commits and workflow runs, read
                  by the server.
                </p>
              </div>
            </Panel>
          )}
          <Panel
            title="Account security"
            action={<Settings2 size={16} className="muted" />}
          >
            <p className="secondary text-[12px]">
              {account.demo
                ? "This is the shared demo account. Its password and email can't be changed, and its sample data resets every hour."
                : "Authentication is handled by the configured Supabase project. Password reset is available from the sign-in screen."}
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
