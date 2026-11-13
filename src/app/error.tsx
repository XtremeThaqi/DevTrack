"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div role="alert" className="panel max-w-xl"><div className="panel-body"><AlertCircle size={22} className="blocked" /><h1 className="mt-4 text-[20px] font-semibold">This screen could not load</h1><p className="secondary mt-2 text-[12px]">The local preview encountered an error. You can retry without changing any project data.</p><button className="btn mt-5" onClick={reset}><RotateCcw size={14} /> Try again</button></div></div>;
}
