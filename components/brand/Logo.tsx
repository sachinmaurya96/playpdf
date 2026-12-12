import Link from "next/link";
import styles from "./Logo.module.css";

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={styles.mark}>
      <path className={styles.page} d="M8 2h12.6L28 9.4V26a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
      <path className={styles.fold} d="M20.6 2v5.4a2 2 0 0 0 2 2H28z" />
      <path className={styles.play} d="M12.5 12.9v8.6c0 .9.95 1.4 1.7 1l7.2-4.3a1.15 1.15 0 0 0 0-2l-7.2-4.3c-.75-.45-1.7.1-1.7 1z" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className={styles.logo} aria-label="PlayPDF home">
      <LogoMark />
      <span className={styles.word}>PlayPDF</span>
    </Link>
  );
}
