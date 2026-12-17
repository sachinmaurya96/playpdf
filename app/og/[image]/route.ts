import { createSocialImage } from "@/lib/og-image";
import { socialImages } from "@/lib/social-images";

// Each PNG is rendered at build time and served as a file on the static host.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return socialImages().map(({ image }) => ({ image }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ image: string }> }) {
  const { image } = await params;
  const card = socialImages().find((entry) => entry.image === image);
  if (!card) return new Response("Image not found", { status: 404 });
  return createSocialImage(card);
}
