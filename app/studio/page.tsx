import { Studio } from "@/components/studio/Studio";
import { JsonLd } from "@/components/site/JsonLd";
import { pageMetadata, SEO_PAGES } from "@/lib/seo";
import { webApplication } from "@/lib/structured-data";
import "./fonts.generated.css";

export const metadata = pageMetadata("/studio/");

export default function StudioPage() {
  return <>
    <Studio />
    <JsonLd data={webApplication({
      path: "/studio/",
      name: "PlayPDF Studio",
      description: SEO_PAGES["/studio/"].description,
      features: ["Add text and images", "Annotate PDFs", "Sign PDFs", "Redact content", "Reorder and rotate pages"],
    })} />
  </>;
}
