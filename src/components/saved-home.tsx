"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDemo } from "@/state/demo-context";
import { listAll } from "@/lib/data-client";
import { boardColumns } from "@/lib/mock-data";
import { formatDeadline, localDateKey, projectHref, upcomingDeadlines } from "@/lib/utils";
import { EmptyState, LoadingStatus, Metric, PageHeading, Panel, Skeleton, SkeletonRows } from "./ui";

type Task = { id: string; column_name: string };
export function SavedHome() {
  const {
    projects,
    loading: projectsLoading,
    error: projectsError,
  } = useDemo();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (projectsLoading || projectsError) return;
    let active = true;
    Promise.all(
      projects.map((project) =>
        listAll<Task>("tasks", { project_id: project.id }),
      ),
    )
      .then((groups) => {
        if (active) {
          setTasks(groups.flat());
          setError("");
          setLoading(false);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Task data unavailable.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [projects, projectsLoading, projectsError]);
  // Placeholders until the data has loaded; empty states only for data that
  // loaded and is empty; neither when loading failed (the alert explains).
  const failed = Boolean(projectsError || error);
  const waiting = !failed && (projectsLoading || loading);
  const projectsReady = !projectsLoading && !projectsError;
  const tasksReady = projectsReady && !loading && !error;
  const unavailable = <p className="muted text-[11px]">Not available.</p>;
  const metricValue = (ready: boolean, value: () => number) =>
    ready ? String(value()) : failed ? "—" : <Skeleton width="34px" height={26} />;
  const current = projects.filter((project) => !project.archived);
  const upcoming = upcomingDeadlines(current, localDateKey(new Date()));
  const distribution = boardColumns.map((name) => ({
    name,
    count: tasks.filter((task) => task.column_name === name).length,
  }));
  return (
    <>
      <PageHeading
        eyebrow="DevTrack / Home"
        title="Development, at a glance"
        description="A focused view of your saved project work."
        action={
          <Link className="btn" href="/projects">
            Browse projects <ArrowRight size={14} />
          </Link>
        }
      />
      {waiting && <LoadingStatus>Loading your workspace…</LoadingStatus>}
      {(error || projectsError) && (
        <p role="alert" className="blocked my-4">
          {error || projectsError}
        </p>
      )}
      <div className="metrics-strip">
        <Metric
          label="Projects"
          value={metricValue(projectsReady, () => current.length)}
          note="Current saved projects"
        />
        <Metric
          label="Active"
          value={metricValue(
            projectsReady,
            () =>
              current.filter((project) => project.status === "Active").length,
          )}
          note="Explicit project status"
        />
        <Metric
          label="Tasks"
          value={metricValue(tasksReady, () => tasks.length)}
          note="Saved task records"
        />
        <Metric
          label="Verified tasks"
          value={metricValue(
            tasksReady,
            () =>
              tasks.filter((task) => task.column_name === "Verified").length,
          )}
          note="Current board column"
          tone="success"
        />
      </div>
      <div className="dashboard-grid">
        <div className="dashboard-stack">
          <Panel title="Projects" subtitle="Open a saved workspace">
            {!projectsReady ? (
              failed ? unavailable : <SkeletonRows rows={3} />
            ) : current.length ? (
              current.map((project) => (
                <Link
                  key={project.id}
                  href={projectHref(project.id)}
                  className="detail-row"
                >
                  <span>
                    <strong>{project.name}</strong>
                    <small className="muted ml-2">{project.status}</small>
                  </span>
                  <ArrowRight size={14} />
                </Link>
              ))
            ) : (
              <EmptyState
                title="No projects yet"
                description="Create your first project to start tracking its work."
                compact
              />
            )}
          </Panel>
          <Panel title="Upcoming deadlines">
            {!projectsReady ? (
              failed ? unavailable : <SkeletonRows rows={2} />
            ) : upcoming.length ? (
              upcoming.map((project) => (
                <div className="detail-row" key={project.id}>
                  <span>{project.name}</span>
                  <strong>{formatDeadline(project.deadline)}</strong>
                </div>
              ))
            ) : (
              <EmptyState
                title="No upcoming deadlines"
                description="Deadlines that are still ahead, for projects that aren't completed, appear here."
                compact
              />
            )}
          </Panel>
        </div>
        <div className="dashboard-stack">
          <Panel
            title="Task status distribution"
            subtitle="Current saved board positions"
          >
            {!tasksReady ? (
              failed ? unavailable : <Skeleton height={220} />
            ) : tasks.length ? (
              <div
                className="h-[260px]"
                role="img"
                aria-label={distribution
                  .map((item) => `${item.name}: ${item.count}`)
                  .join(", ")}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={distribution}
                    margin={{ top: 10, right: 8, bottom: 30, left: -20 }}
                  >
                    <CartesianGrid stroke="#30343b" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#9ca3af", fontSize: 10 }}
                      angle={-24}
                      textAnchor="end"
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#9ca3af", fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#1d2127",
                        border: "1px solid #3b4149",
                        color: "#fff",
                      }}
                    />
                    <Bar dataKey="count" fill="#48d6ca" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No task data"
                description="Create tasks to chart their current board status."
                compact
              />
            )}
          </Panel>
          <Panel title="Activity history">
            {waiting ? (
              <SkeletonRows rows={2} />
            ) : (
              <EmptyState
                title="No historical series"
                description="DevTrack has no imported GitHub activity or backfilled task changes."
                compact
              />
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
