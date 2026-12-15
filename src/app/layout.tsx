import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/app-shell";
import { DemoProvider } from "@/state/demo-context";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DevTrack — Developer workspace", template: "%s · DevTrack" },
  description: "A focused workspace for tracking development projects: tasks, milestones, notes and reports.",
};

// Render every page per request: the proxy's CSP nonce exists only then, and
// a prerendered page's scripts would carry no nonce and be blocked.
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return <html lang="en"><body><DemoProvider><AppShell>{children}</AppShell></DemoProvider></body></html>;
}
