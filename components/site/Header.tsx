import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { MobileNav } from "./MobileNav";
import styles from "./Header.module.css";

export interface NavItem {
  href: string;
  label: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/studio/", label: "Studio" },
  { href: "/dashboard/", label: "Tools" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/privacy/", label: "Privacy" },
];

export function Header({ current }: { current?: "tools" | "privacy" }) {
  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Logo />
        <nav className={styles.nav} aria-label="Main">
          <ul className={styles.links}>
            {NAV_ITEMS.map((item) => {
              const isCurrent =
                (current === "tools" && item.href === "/dashboard/") || (current === "privacy" && item.href === "/privacy/");
              return (
                <li key={item.href}>
                  <Link href={item.href} className={styles.link} aria-current={isCurrent ? "page" : undefined}>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className={styles.actions}>
          <ThemeToggle />
          <Link href="/dashboard/" className={`btn btn-primary ${styles.cta}`}>
            Explore tools <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <MobileNav items={NAV_ITEMS} />
        </div>
      </div>
    </header>
  );
}
