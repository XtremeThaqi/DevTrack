import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { DemoProvider } from "@/state/demo-context";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DevTrack — Developer workspace", template: "%s · DevTrack" },
  description: "A focused developer project workspace. Phase 1 uses a clearly labeled supplied snapshot and session-only interactions.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><DemoProvider><AppShell>{children}</AppShell></DemoProvider></body></html>;
}
