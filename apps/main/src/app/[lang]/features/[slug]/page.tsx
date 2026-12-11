import {
  MARKETING_CONTENT,
  getMarketingPageMetadata,
} from "@/components/marketing/marketing-content";
import { MarketingPage } from "@/components/marketing/marketing-page";
import { FEATURE_SLUGS, isFeatureSlug } from "@/lib/public/marketing-pages";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/features/[slug]">;

/** Written whole before it's served, one page per slug, so an unknown one answers a real 404. */
export const ensureStatic = "navigation";

/**
 * The page is all one static answer, so it reads its address outside any boundary: inside one, its
 * skeleton would ship in the HTML, and a slow first visit would show it. Links prefetch it in full,
 * so a tap is still instant without the check.
 */
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return FEATURE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return isFeatureSlug(slug) ? getMarketingPageMetadata(slug) : {};
}

export default async function Feature({ params }: Props) {
  const { slug } = await params;

  if (!isFeatureSlug(slug)) {
    notFound();
  }

  return (
    <>
      <PageStyles file="[lang]/features/[slug]/page.tsx" />
      <MarketingPage content={await MARKETING_CONTENT[slug]()} slug={slug} />
    </>
  );
}
