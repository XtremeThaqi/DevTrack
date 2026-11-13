export default function Loading() {
  return <div role="status" aria-label="Loading screen" className="animate-pulse"><div className="mb-6 h-7 w-56 rounded bg-raised" /><div className="metrics-strip"><div className="metric"><div className="h-4 w-24 rounded bg-raised" /></div><div className="metric"><div className="h-4 w-24 rounded bg-raised" /></div><div className="metric"><div className="h-4 w-24 rounded bg-raised" /></div><div className="metric"><div className="h-4 w-24 rounded bg-raised" /></div></div><div className="panel h-52" /><span className="sr-only">Loading…</span></div>;
}
