import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";

export const metadata = {
  title: "Page not found",
  description: "This PlayPDF page could not be found. Browse the available PDF tools to continue.",
  robots: { index: false, follow: true },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="container" style={{ paddingTop: 80, display: "grid", gap: 16, justifyItems: "start" }}>
        <p className="eyebrow">Page not found</p>
        <h1 className="section-title">This page isn&apos;t here.</h1>
        <p className="lead">The tool may not be available yet, or the address may have a typo.</p>
        <Link href="/dashboard/" className="btn btn-primary">
          See all tools <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </main>
      <Footer />
    </>
  );
}
