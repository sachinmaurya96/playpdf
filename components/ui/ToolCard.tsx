import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ToolDef } from "@/lib/catalog";
import { ToolIcon } from "./ToolIcon";
import styles from "./ToolCard.module.css";

export function ToolCard({ tool, headingLevel = 3 }: { tool: ToolDef; headingLevel?: 2 | 3 | 4 }) {
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  return (
    <Link href={`/${tool.slug}/`} className={styles.card} data-category={tool.category}>
      <span className={styles.tile} aria-hidden="true">
        <ToolIcon icon={tool.icon} size={20} />
      </span>
      <span className={styles.body}>
        <H className={styles.name}>
          {tool.name}
          {tool.status === "experimental" && <span className="badge badge-experimental">Experimental</span>}
        </H>
        <span className={styles.desc}>{tool.short}</span>
      </span>
      <ArrowRight className={styles.arrow} size={18} aria-hidden="true" />
    </Link>
  );
}

export function CategoryTile({ category, children }: { category: string; children: React.ReactNode }) {
  return (
    <span className={styles.tile} data-category={category} aria-hidden="true">
      {children}
    </span>
  );
}
