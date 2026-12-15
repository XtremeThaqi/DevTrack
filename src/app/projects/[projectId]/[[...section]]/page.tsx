import { ProjectRoute } from "@/components/project-route";
import { parseNoteFilter } from "@/lib/project-sections";

export default async function ProjectPage({ params, searchParams }: {
  params: Promise<{ projectId: string; section?: string[] }>;
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const { projectId, section } = await params;
  const { type } = await searchParams;
  return <ProjectRoute projectId={projectId} section={section?.[0] ?? "overview"} extraSegments={section?.slice(1) ?? []} noteFilter={parseNoteFilter(Array.isArray(type) ? type[0] : type)} />;
}
