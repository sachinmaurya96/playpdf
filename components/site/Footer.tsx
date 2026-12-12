import Link from "next/link";
import { CATEGORIES, availableTools } from "@/lib/catalog";
import { Logo } from "@/components/brand/Logo";
import styles from "./Footer.module.css";

const INFO_LINKS = [
  { href: "/studio/", label: "PlayPDF Studio" },
  { href: "/dashboard/", label: "All tools" },
  { href: "/privacy/", label: "Privacy" },
  { href: "/about/", label: "About" },
  { href: "/accessibility/", label: "Accessibility" },
  { href: "/terms/", label: "Terms" },
  { href: "/licenses/", label: "Open-source licences" },
];

export function Footer() {
  const tools = availableTools();
  const groups = CATEGORIES.map((c) => ({ category: c, tools: tools.filter((t) => t.category === c.id) })).filter(
    (g) => g.tools.length > 0,
  );

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.top}>
          <div className={styles.brand}>
            <Logo />
            <p className={styles.tagline}>Play with PDFs, not with your privacy.</p>
            <p className={styles.small}>
              Documents are processed in your browser on this device. Some tools download software or AI models
              before they can run; those downloads never include your documents.
            </p>
          </div>
          <nav className={styles.cols} aria-label="Footer">
            {groups.map((g) => (
              <div key={g.category.id} className={styles.col}>
                <h2 className={styles.heading}>{g.category.name}</h2>
                <ul>
                  {g.tools.map((t) => (
                    <li key={t.slug}>
                      <Link href={`/${t.slug}/`}>{t.name}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className={styles.col}>
              <h2 className={styles.heading}>PlayPDF</h2>
              <ul>
                {INFO_LINKS.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>
        <div className={styles.bottom}>
          <p>Web hosting may record your IP address and the pages you request. No analytics or tracking scripts are used.</p>
        </div>
      </div>
    </footer>
  );
}
