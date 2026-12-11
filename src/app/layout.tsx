import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { DemoProvider } from "@/state/demo-context";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DevTrack — Developer workspace", template: "%s · DevTrack" },
  description: "A focused workspace for tracking development projects: tasks, milestones, notes and reports.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><DemoProvider><AppShell>{children}</AppShell></DemoProvider></body></html>;
}
