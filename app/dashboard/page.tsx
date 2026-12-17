import { Suspense } from "react";
import { Dashboard, DashboardWithParams } from "@/components/dashboard/Dashboard";
import { availableTools, plannedTools, popularTools } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/site/JsonLd";
import { absoluteUrl } from "@/lib/site";
import { routedTools } from "@/lib/routes";

export const metadata = pageMetadata("/dashboard/");

export default function DashboardPage() {
  const props = { tools: availableTools(), planned: plannedTools(), popular: popularTools() };
  return (
    <>
      <Suspense fallback={<Dashboard {...props} category={null} />}>
        <DashboardWithParams {...props} />
      </Suspense>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "All PDF tools",
        url: absoluteUrl("/dashboard/"),
        isPartOf: { "@id": absoluteUrl("/#website") },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: routedTools().filter((tool) => tool.status === "ready").map((tool, i) => ({
            "@type": "ListItem", position: i + 1, name: tool.name, url: absoluteUrl(`/${tool.slug}/`),
          })),
        },
      }} />
    </>
  );
}
