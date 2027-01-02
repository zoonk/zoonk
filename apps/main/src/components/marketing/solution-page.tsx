import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type FeatureSlug, type SolutionSlug, getSolutionHref } from "@/lib/public/marketing-pages";
import { breadcrumbJsonLd } from "@/lib/public/structured-data";
import { SOLUTION_LOOKS } from "@/lib/public/tones";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { type ReactNode } from "react";
import { RelatedPosters } from "./feature-posters";
import { type Idea, IdeaSection } from "./idea-section";
import { getFeatureNames, getSolutionNames } from "./marketing-names";
import { MarketingQuestions } from "./marketing-questions";
import { type MarketingQuestion } from "./pages/shared-questions";
import "@/components/public/public-site.css";
import "@/components/public/public-solutions.css";

/** One idea of a solution page, which leads to the feature that does it. */
type SolutionIdea = Omit<Idea, "id" | "link"> & { feature: FeatureSlug };

export type SolutionContent = {
  /** The features under "Also in your plan". */
  also: readonly FeatureSlug[];
  /** The page's last line, over the closing goal box. */
  closing: ReactNode;
  description: string;
  /** The goal in the closing box. */
  example: string;
  /** The first screen: its words, its goal box and the product at work (`poster-hero.tsx`). */
  hero: ReactNode;
  ideas: readonly SolutionIdea[];
  /** Zu's mood on the closing field. */
  mood: BuddyExpression;
  /** What it costs beside what it stands in for (`CostSection`, `PaySection`), on the side the last idea leaves free. */
  cost: (side: { flip: boolean }) => ReactNode;
  /** The paper field after the first screen, for a page whose first idea doesn't open on the problem. */
  problem?: ReactNode;
  questions: readonly MarketingQuestion[];
  /** The search result's and the browser tab's title, whole. */
  title: string;
};

export async function getSolutionMetadata({
  content,
  slug,
}: {
  content: SolutionContent;
  slug: SolutionSlug;
}): Promise<Metadata> {
  const [language, names] = await Promise.all([lang(), getSolutionNames()]);
  const href = getSolutionHref(slug);

  return {
    alternates: getLocalizedAlternates({ href, language }),
    description: content.description,
    openGraph: getPageShareCardImage({ alt: names[slug].name, href, locale: language }),
    title: { absolute: content.title },
  };
}

export async function SolutionPage({
  content,
  slug,
}: {
  content: SolutionContent;
  slug: SolutionSlug;
}) {
  const [t, locale, names, features] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getSolutionNames(),
    getFeatureNames(),
  ]);

  const { name } = names[slug];
  const pathname = getSolutionHref(slug);
  const { tone } = SOLUTION_LOOKS[slug];

  const jsonLd = [
    breadcrumbJsonLd([
      { name: t("Solutions"), url: getLocalizedUrl({ href: "/solutions", language: locale }) },
      { name, url: getLocalizedUrl({ href: pathname, language: locale }) },
    ]),
    faqJsonLd(content.questions),
  ];

  return (
    <PublicPage
      closing={
        <SiteClosing
          example={content.example}
          mood={content.mood}
          title={content.closing}
          tone={tone}
        />
      }
      ownStart
      pathname={pathname}
      tone={tone}
    >
      <JsonLd items={jsonLd} />
      <PublicViewTracker contentId={slug} page="solution" />

      {content.hero}
      {content.problem}

      {content.ideas.map(({ feature, ...idea }, index) => (
        <IdeaSection
          flip={index % 2 === 1}
          idea={{ ...idea, id: feature, link: { name: features[feature].name, slug: feature } }}
          key={feature}
        />
      ))}

      {content.cost({ flip: content.ideas.length % 2 === 1 })}
      <MarketingQuestions questions={content.questions} />
      <RelatedPosters
        slugs={content.also}
        title={t({
          description:
            "Heading over a solution page's last features: more of what a study plan includes.",
          message: "Also in your plan",
        })}
      />
    </PublicPage>
  );
}
