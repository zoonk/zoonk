import {
  MARKETING_CONTENT,
  getMarketingPageMetadata,
} from "@/components/marketing/marketing-content";
import { MarketingPage } from "@/components/marketing/marketing-page";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { FEATURE_SLUGS, isFeatureSlug } from "@/lib/public/marketing-pages";
import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/features/[slug]">;

/** Written whole before it's served, one page per slug, so an unknown one answers a real 404. */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return FEATURE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return isFeatureSlug(slug) ? getMarketingPageMetadata(slug) : {};
}

async function FeatureContent({ params }: Pick<Props, "params">) {
  const { slug } = await params;

  if (!isFeatureSlug(slug)) {
    notFound();
  }

  return <MarketingPage content={await MARKETING_CONTENT[slug]()} slug={slug} />;
}

/** A link prefetches the whole page; the skeleton shows only when a tap beats that prefetch. */
export default function Feature({ params }: Props) {
  return (
    <Suspense fallback={<PublicPageSkeleton />}>
      <FeatureContent params={params} />
    </Suspense>
  );
}
