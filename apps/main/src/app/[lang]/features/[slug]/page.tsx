import { FEATURE_CONTENT, getFeaturePageMetadata } from "@/components/marketing/feature-content";
import { FeaturePage } from "@/components/marketing/feature-page";
import { PublicNotFound } from "@/components/public/public-not-found";
import { FEATURE_SLUGS, isFeatureSlug } from "@/lib/public/marketing-pages";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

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
  return isFeatureSlug(slug) ? getFeaturePageMetadata(slug) : getNotFoundMetadata();
}

export default async function Feature({ params }: Props) {
  const { slug } = await params;

  if (!isFeatureSlug(slug)) {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  return <FeaturePage content={await FEATURE_CONTENT[slug]()} slug={slug} />;
}
