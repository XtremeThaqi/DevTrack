import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return <div className="panel max-w-xl"><div className="panel-body"><p className="eyebrow">DevTrack / 404</p><h1 className="text-[20px] font-semibold">Page not found</h1><p className="secondary mt-2 text-[12px]">This route is not part of the current workspace.</p><Link className="btn mt-5" href="/"><ArrowLeft size={14} /> Back to Home</Link></div></div>;
}
