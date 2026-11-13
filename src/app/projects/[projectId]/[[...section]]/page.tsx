import { ProjectRoute } from "@/components/project-route";

export default async function ProjectPage({ params }: {
  params: Promise<{ projectId: string; section?: string[] }>;
}) {
  const { projectId, section } = await params;
  return <ProjectRoute projectId={projectId} section={section?.[0] ?? "overview"} extraSegments={section?.slice(1) ?? []} />;
}
