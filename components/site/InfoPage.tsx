import { Header } from "./Header";
import { Footer } from "./Footer";
import styles from "./InfoPage.module.css";

export function InfoPage({
  eyebrow,
  title,
  lead,
  updated,
  current,
  children,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  updated?: string;
  current?: "privacy";
  children: React.ReactNode;
}) {
  return (
    <>
      <Header current={current} />
      <main id="main" className={`container ${styles.page}`}>
        <header className={styles.head}>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className={styles.title}>{title}</h1>
          <p className="lead">{lead}</p>
          {updated && <p className={styles.updated}>Last updated {updated}</p>}
        </header>
        <div className={`prose ${styles.body}`}>{children}</div>
      </main>
      <Footer />
    </>
  );
}
