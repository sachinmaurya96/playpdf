"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft, LayoutGrid, Menu, Search, ShieldCheck, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CATEGORIES, searchTools, type CategoryId, type ToolDef } from "@/lib/catalog";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { ToolCard } from "@/components/ui/ToolCard";
import { ToolIcon } from "@/components/ui/ToolIcon";
import styles from "./Dashboard.module.css";

interface Props {
  tools: ToolDef[];
  planned: ToolDef[];
  popular: ToolDef[];
}

/** Reads ?category= on the client; the static HTML renders the full list. */
export function DashboardWithParams(props: Props) {
  const raw = useSearchParams().get("category");
  const category = CATEGORIES.some((c) => c.id === raw) ? (raw as CategoryId) : null;
  return <Dashboard {...props} category={category} />;
}

export function Dashboard({ tools, planned, popular, category }: Props & { category: CategoryId | null }) {
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsId = useId();

  const pool = category ? tools.filter((t) => t.category === category) : tools;
  const results = useMemo(() => searchTools(query, pool), [query, pool]);
  const plannedMatches = useMemo(
    () => (query.trim() ? searchTools(query, planned) : []).slice(0, 6),
    [query, planned],
  );
  const searching = query.trim() !== "";
  const counts = useMemo(() => {
    const m = new Map<CategoryId, number>();
    for (const t of tools) m.set(t.category, (m.get(t.category) ?? 0) + 1);
    return m;
  }, [tools]);

  // Ctrl/Cmd+K focuses search, unless the user is typing somewhere else.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && t !== searchRef.current) return;
      e.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activeName = category ? CATEGORIES.find((c) => c.id === category)!.name : "All tools";
  const grouped = CATEGORIES.map((c) => ({ c, items: results.filter((t) => t.category === c.id) })).filter((g) => g.items.length);
  const showPopular = !category && !searching && popular.length > 0;

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Workspace">
        <Logo />
        <SideNav category={category} counts={counts} total={tools.length} />
        <div className={styles.sideFoot}>
          <Link href="/privacy/" className={styles.sideLink}>
            <ShieldCheck size={18} aria-hidden="true" /> Privacy
          </Link>
          <Link href="/" className={`${styles.sideLink} ${styles.home}`}>
            <ArrowLeft size={18} aria-hidden="true" /> Back home
          </Link>
          <ThemeToggle showLabel className={styles.sideLink} />
        </div>
      </aside>

      <header className={styles.topbar}>
        <Logo />
        <div className={styles.topActions}>
          <ThemeToggle />
          <button
            type="button"
            className="icon-btn"
            aria-expanded={drawer}
            aria-controls="dash-drawer"
            aria-label={drawer ? "Close menu" : "Open menu"}
            onClick={() => setDrawer((v) => !v)}
          >
            {drawer ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
        <div id="dash-drawer" className={styles.drawer} hidden={!drawer}>
          <SideNav category={category} counts={counts} total={tools.length} onNavigate={() => setDrawer(false)} />
          <div className={styles.drawerFoot}>
            <Link href="/privacy/" className={styles.sideLink} onClick={() => setDrawer(false)}>
              <ShieldCheck size={18} aria-hidden="true" /> Privacy
            </Link>
            <Link href="/" className={styles.sideLink} onClick={() => setDrawer(false)}>
              <ArrowLeft size={18} aria-hidden="true" /> Back home
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className={styles.main}>
        <div className={styles.intro}>
          <p className="eyebrow">Your private PDF workspace</p>
          <h1 className={styles.title}>What are we working on today?</h1>
          <p className="lead">Find the right tool. Your documents stay on this device.</p>
        </div>

        <div className={styles.searchRow} role="search">
          <label htmlFor="tool-search" className="visually-hidden">
            Search tools
          </label>
          <Search className={styles.searchIcon} size={20} aria-hidden="true" />
          <input
            ref={searchRef}
            id="tool-search"
            type="search"
            className={styles.search}
            placeholder="Search tools, e.g. merge, rotate, images…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                setQuery("");
              }
            }}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={resultsId}
          />
          {query ? (
            <button type="button" className={`icon-btn icon-btn-sm ${styles.clear}`} aria-label="Clear search" onClick={() => setQuery("")}>
              <X size={18} aria-hidden="true" />
            </button>
          ) : (
            <span className={styles.kbdHint} aria-hidden="true">
              <kbd className="kbd">⌘</kbd>
              <kbd className="kbd">K</kbd>
            </span>
          )}
        </div>

        <nav className={styles.chips} aria-label="Categories">
          <ul>
            <li>
              <Link href="/dashboard/" className={styles.chip} aria-current={!category ? "page" : undefined} scroll={false}>
                All tools
              </Link>
            </li>
            {CATEGORIES.filter((c) => counts.get(c.id)).map((c) => (
              <li key={c.id}>
                <Link
                  href={`/dashboard/?category=${c.id}`}
                  className={styles.chip}
                  aria-current={category === c.id ? "page" : undefined}
                  scroll={false}
                >
                  {c.shortName}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <p id={resultsId} className={styles.count} role="status" aria-live="polite">
          {searching
            ? `${results.length} ${results.length === 1 ? "tool matches" : "tools match"} “${query.trim()}”${category ? ` in ${activeName}` : ""}`
            : `${pool.length} ${pool.length === 1 ? "tool" : "tools"}${category ? ` in ${activeName}` : " available"}`}
        </p>

        {showPopular && (
          <section className={styles.group} aria-labelledby="popular-h">
            <h2 id="popular-h" className={styles.groupTitle}>
              Popular tools
            </h2>
            <ul className={styles.grid}>
              {popular.map((t) => (
                <li key={t.slug}>
                  <ToolCard tool={t} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {results.length === 0 ? (
          <div className={styles.empty}>
            {searching ? (
              <>
                <p className={styles.emptyTitle}>No available tools match “{query.trim()}”.</p>
                <p>Try a simpler word such as “merge”, “images” or “rotate”.</p>
              </>
            ) : (
              <p className={styles.emptyTitle}>No tools are available in this category yet.</p>
            )}
            <div className={styles.emptyActions}>
              {searching && (
                <button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>
                  Clear search
                </button>
              )}
              {category && (
                <Link href="/dashboard/" className="btn btn-quiet">
                  Search all categories
                </Link>
              )}
            </div>
          </div>
        ) : (
          grouped.map(({ c, items }) => (
            <section key={c.id} className={styles.group} aria-labelledby={`g-${c.id}`}>
              <div className={styles.groupHead}>
                <h2 id={`g-${c.id}`} className={styles.groupTitle}>
                  {c.name}
                </h2>
                <p className={styles.groupBlurb}>{c.blurb}</p>
              </div>
              <ul className={styles.grid}>
                {items.map((t) => (
                  <li key={t.slug}>
                    <ToolCard tool={t} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}

        {(searching ? plannedMatches.length > 0 : !category && planned.length > 0) && (
          <section className={styles.roadmap} aria-labelledby="roadmap-h">
            <h2 id="roadmap-h" className={styles.roadmapTitle}>
              Coming later
            </h2>
            <p className={styles.roadmapLead}>
              {searching
                ? "These match your search but aren't available yet."
                : "Planned tools that aren't available yet. They'll appear above once they pass their checks."}
            </p>
            <ul className={styles.roadmapList}>
              {(searching ? plannedMatches : planned).map((t) => (
                <li key={t.slug} data-category={t.category}>
                  <span className={styles.roadmapIcon} aria-hidden="true">
                    <ToolIcon icon={t.icon} size={16} />
                  </span>
                  {t.name}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function SideNav({
  category,
  counts,
  total,
  onNavigate,
}: {
  category: CategoryId | null;
  counts: Map<CategoryId, number>;
  total: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Tool categories" className={styles.sideNav}>
      <p className={styles.sideLabel}>Workspace</p>
      <ul>
        <li>
          <Link
            href="/dashboard/"
            className={styles.navItem}
            aria-current={pathname?.startsWith("/dashboard") && !category ? "page" : undefined}
            onClick={onNavigate}
            scroll={false}
          >
            <LayoutGrid size={18} aria-hidden="true" />
            <span>All tools</span>
            <span className={`${styles.navCount} num`}>{total}</span>
          </Link>
        </li>
        {CATEGORIES.map((c) => {
          const n = counts.get(c.id) ?? 0;
          if (!n) return null;
          return (
            <li key={c.id}>
              <Link
                href={`/dashboard/?category=${c.id}`}
                className={styles.navItem}
                aria-current={category === c.id ? "page" : undefined}
                onClick={onNavigate}
                scroll={false}
              >
                <span className={styles.navDot} data-category={c.id} aria-hidden="true" />
                <span>{c.name}</span>
                <span className={`${styles.navCount} num`}>{n}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
