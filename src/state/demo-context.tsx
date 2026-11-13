"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { seedProjects, type Project } from "@/lib/mock-data";

interface DemoContextValue {
  projects: Project[];
  createProject: (project: Omit<Project, "id" | "kind" | "pinned" | "archived">) => string;
  updateProject: (id: string, patch: Partial<Project>) => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>(seedProjects);
  const value = useMemo<DemoContextValue>(() => ({
    projects,
    createProject: (input) => {
      const id = `session-${crypto.randomUUID()}`;
      setProjects((current) => [...current, { ...input, id, kind: "session", pinned: false, archived: false }]);
      return id;
    },
    updateProject: (id, patch) => setProjects((current) =>
      current.map((project) => project.id === id ? { ...project, ...patch } : project)),
  }), [projects]);

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const value = useContext(DemoContext);
  if (!value) throw new Error("useDemo must be used inside DemoProvider");
  return value;
}
