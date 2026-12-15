"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, ArrowLeftToLine, ArrowRightToLine, Blocks, ChevronDown, ChevronRight, FileText, FolderKanban, House, LayoutDashboard, LogOut, Menu, NotebookPen, Search, Settings, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { useDemo } from "@/state/demo-context";
import { githubSyncLabel, useGitHubSync } from "@/lib/github-sync";
import { defaultProject, projectHref } from "@/lib/utils";
import { findProjectSection, projectSections, type ProjectSectionKey } from "@/lib/project-sections";
import { Modal, Skeleton } from "./ui";
import { signOut } from "@/app/auth/actions";

const globalNav: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Home", href: "/", icon: House },
  { label: "Projects", href: "/projects", icon: FolderKanban },
];
const sectionIcons: Record<ProjectSectionKey, LucideIcon> = {
  overview: LayoutDashboard,
  board: Blocks,
  notes: NotebookPen,
  docs: FileText,
};
const projectNav = projectSections.map((section) => ({ label: section.label, segment: section.slug, icon: sectionIcons[section.key] }));

function NavLink({ href, icon: Icon, label, active, onClick, collapsed }: {
  href: string; icon: LucideIcon; label: string; active: boolean; onClick?: () => void; collapsed?: boolean;
}) {
  return <Link href={href} onClick={onClick} className={`nav-link ${active ? "nav-active" : ""}`} aria-current={active ? "page" : undefined} title={collapsed ? label : undefined}>
    <Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span className="nav-label">{label}</span>
  </Link>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { projects, configured, loading, appearance, account, loadAccount, resetAccount, refresh } = useDemo();
  const prefersReduced = useReducedMotion() || appearance.reduce_motion;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const routeProjectId = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  const routeSection = routeProjectId ? findProjectSection(pathname.split("/")[3] ?? "overview") : undefined;
  const isLogin = pathname === "/login" || pathname.startsWith("/auth/");
  // The sidebar follows the open project, then the last one opened in this
  // visit, then the pinned (or most recently updated) project.
  const [lastProjectId, setLastProjectId] = useState<string | null>(null);
  const chosenId = isLogin ? null : routeProjectId ?? lastProjectId;
  if (chosenId !== lastProjectId && (isLogin || routeProjectId)) setLastProjectId(chosenId);
  const findCurrent = (id: string | null | undefined) => projects.find((project) => project.id === id && (id === routeProjectId || !project.archived));
  const currentProject = findCurrent(chosenId) ?? (configured ? defaultProject(projects) : findCurrent("sofra") ?? projects[0]);
  const sync = useGitHubSync(currentProject?.id);
  const syncLabel = githubSyncLabel({ configured, repositoryUrl: currentProject?.repository, sync });
  const closeMenus = useCallback(() => { setMobileOpen(false); setSwitcherOpen(false); }, []);
  // The shell outlives sign-in. Each signed-in visit (the first page load, or
  // arriving from the sign-in screens) loads the saved appearance, account
  // flags and project list; the sign-in screens drop the previous account's.
  useEffect(() => {
    if (isLogin) resetAccount();
    else {
      void loadAccount();
      void refresh();
    }
  }, [isLogin, loadAccount, resetAccount, refresh]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); setCommandOpen(true);
      }
      if (event.key === "Escape") closeMenus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeMenus]);
  useEffect(() => { if (commandOpen) searchRef.current?.focus(); }, [commandOpen]);
  useEffect(() => {
    if (!mobileOpen) return;
    const nav = mobileNavRef.current;
    const trigger = mobileTriggerRef.current;
    nav?.querySelector<HTMLElement>(".mobile-close")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !nav) return;
      const items = Array.from(nav.querySelectorAll<HTMLElement>("a[href],button:not(:disabled)"))
        .filter((item) => getComputedStyle(item).display !== "none");
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); trigger?.focus(); };
  }, [mobileOpen]);

  if (isLogin) return <main className="login-route">{children}</main>;
  // The preview's populated project is "sofra"; with an account, project links
  // follow the current project, and are hidden when there is none.
  const activeProject = routeProjectId ?? currentProject?.id;
  const commands = [
    ...globalNav.map((item) => ({ label: item.label, href: item.href, group: "Global" })),
    ...(activeProject ? projectNav.map((item) => ({ label: item.label, href: projectHref(activeProject, item.segment), group: "Workspace" })) : []),
    { label: "Settings", href: "/settings", group: "Account" },
  ].filter((item) => item.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

  const sidebar = <div className="sidebar-inner">
    <div className="brand-row"><Link href="/" onClick={closeMenus} className="brand" aria-label="DevTrack home"><span className="brand-mark"><Activity size={18} strokeWidth={2.3} /></span><span className="brand-name">DevTrack</span></Link><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={19} /></button></div>
    <div className="sidebar-content">
      <p className="nav-heading">Workspace</p>
      <nav aria-label="Global navigation">{globalNav.map((item) => <NavLink key={item.href} {...item} active={pathname === item.href} onClick={closeMenus} collapsed={collapsed} />)}</nav>
      <div className="project-switch-wrap">
        <button className="project-switch" aria-expanded={switcherOpen} onClick={() => setSwitcherOpen((value) => !value)}>
          <span className="project-monogram" aria-hidden="true">{loading ? "" : currentProject?.name[0] ?? "·"}</span><span className="switch-copy">{loading ? <><Skeleton width="96px" height={12} /><Skeleton width="64px" /><span className="sr-only">Loading projects</span></> : <><strong>{currentProject?.name ?? "No projects"}</strong><small>{!currentProject ? "Create a project" : configured ? currentProject.status : currentProject.kind === "example" ? "Example project" : currentProject.kind === "session" ? "Session project" : "Populated workspace"}</small></>}</span><ChevronDown size={14} className="switch-chevron" aria-hidden="true" /><span className="sr-only">Switch project</span>
        </button>
        {switcherOpen && <div className="switch-menu" aria-label="Projects">{projects.filter((project) => !project.archived).map((project) => <button key={project.id} onClick={() => { closeMenus(); router.push(projectHref(project.id)); }}><span className="project-monogram">{project.name[0]}</span><span><strong>{project.name}</strong><small>{configured ? project.status : project.kind === "example" ? "Example" : project.kind === "session" ? "Session only" : "Populated"}</small></span></button>)}</div>}
      </div>
      {activeProject && <div className="sidebar-project-nav"><p className="nav-heading project-nav-heading">Project navigation</p>
      <nav aria-label="Project navigation">{projectNav.map((item) => {
        const href = projectHref(activeProject, item.segment);
        return <NavLink key={item.label} href={href} icon={item.icon} label={item.label} active={pathname === href} onClick={closeMenus} collapsed={collapsed} />;
      })}</nav></div>}
    </div>
    <div className="sidebar-footer"><div className="snapshot-note"><span className="snapshot-dot" /><span className="snapshot-copy">{configured ? account.demo ? "Shared demo workspace" : "Account workspace" : "Supplied snapshot"}<br />{(account.demo || !configured || account.github) && <small>{account.demo ? "Sample data resets every hour" : syncLabel}</small>}</span></div><NavLink href="/settings" icon={Settings} label="Settings" active={pathname === "/settings"} onClick={closeMenus} collapsed={collapsed} />{configured && <form action={signOut}><button className="nav-link" type="submit" title={collapsed ? "Sign out" : undefined}><LogOut size={17} strokeWidth={1.8} aria-hidden="true" /><span className="nav-label">Sign out</span></button></form>}<button className="nav-link collapse-control" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <ArrowRightToLine size={17} /> : <ArrowLeftToLine size={17} />}<span className="nav-label">{collapsed ? "Expand" : "Collapse"}</span></button></div>
  </div>;

  return <MotionConfig reducedMotion={appearance.reduce_motion ? "always" : "user"}><div className={`app-frame ${collapsed ? "app-collapsed" : ""}`}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar" aria-label="Main sidebar">{sidebar}</aside>
    <header className="mobile-topbar"><button ref={mobileTriggerRef} className="icon-button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={20} /></button><Link className="mobile-brand" href="/"><span className="brand-mark"><Activity size={16} /></span>DevTrack</Link><button className="icon-button" aria-label="Search screens" onClick={() => setCommandOpen(true)}><Search size={18} /></button></header>
    <AnimatePresence>{mobileOpen && <motion.div className="mobile-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeMenus}><motion.aside ref={mobileNavRef} className="mobile-sidebar" initial={{ x: prefersReduced ? 0 : -250 }} animate={{ x: 0 }} exit={{ x: prefersReduced ? 0 : -250 }} transition={{ duration: prefersReduced ? 0 : 0.16 }} onClick={(event) => event.stopPropagation()} aria-label="Mobile navigation">{sidebar}</motion.aside></motion.div>}</AnimatePresence>
    <div className="main-column"><header className="desktop-topbar"><div className="breadcrumb"><span>DevTrack</span><ChevronRight size={13} /><span>{routeProjectId ? currentProject?.name ?? "Project" : pathname === "/projects" ? "Projects" : pathname === "/settings" ? "Settings" : "Home"}</span>{routeSection && routeSection.key !== "overview" && <><ChevronRight size={13} /><span>{routeSection.label}</span></>}</div><div className="topbar-actions">{(account.demo || !configured) && <span className="topbar-snapshot"><span className="snapshot-dot" /> {configured ? "Shared demo" : "Snapshot data"}</span>}<button className="search-trigger" onClick={() => setCommandOpen(true)}><Search size={15} aria-hidden="true" /><span>Search screens</span><kbd>⌘ K</kbd></button></div></header>
      <motion.main id="main-content" key={pathname} initial={prefersReduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.17 }} className="content" tabIndex={-1}>{routeProjectId && <nav className="project-tabs" aria-label="Project navigation">{projectNav.map((item) => {
        const href = projectHref(routeProjectId, item.segment);
        return <Link key={item.label} href={href} className={`tab ${pathname === href ? "tab-active" : ""}`} aria-current={pathname === href ? "page" : undefined}>{item.label}</Link>;
      })}</nav>}{children}</motion.main>
    </div>
    <Modal open={commandOpen} title="Go to a screen" description="Search DevTrack screens. Press Escape to close." onClose={() => setCommandOpen(false)} className="command-modal">
      <div className="command-input-row"><Search size={18} /><input ref={searchRef} className="command-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search screens…" aria-label="Search screens" /><kbd>ESC</kbd></div>
      <div className="command-results">{commands.length ? commands.map((item) => <button key={item.href} onClick={() => { setCommandOpen(false); setQuery(""); router.push(item.href); }}><span>{item.label}</span><small>{item.group}</small></button>) : <p className="muted command-empty">No matching screens</p>}</div>
    </Modal>
  </div></MotionConfig>;
}
