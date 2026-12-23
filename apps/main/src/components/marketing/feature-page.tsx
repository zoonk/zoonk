import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type FeatureSlug, getFeatureHref, isToolPage } from "@/lib/public/marketing-pages";
import { breadcrumbJsonLd } from "@/lib/public/structured-data";
import { FEATURE_LOOKS } from "@/lib/public/tones";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { Say } from "@zoonk/ui/components/poster";
import { getExtracted } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { RelatedPosters } from "./feature-posters";
import { type Idea, IdeaSection } from "./idea-section";
import { getFeatureNames, getToolNames } from "./marketing-names";
import { MarketingQuestions } from "./marketing-questions";
import { type MarketingQuestion } from "./pages/shared-questions";
import "@/components/public/public-features.css";
import "@/components/public/public-site.css";

/** A section a page draws itself, where words beside a scene don't fit it. */
type OwnSection = { id: string; section: ReactNode };

export type FeaturePageContent = {
  /** The closing box's example, after "I want to". */
  closing: string;
  /** The page's own last line over the closing box; without one it asks for the goal. */
  closingTitle?: ReactNode;
  description: string;
  /** The first screen: its words, its action and the feature at work (`poster-hero.tsx`). */
  hero: ReactNode;
  ideas: readonly (Idea | OwnSection)[];
  /** Zu's mood on the closing field. */
  mood: BuddyExpression;
  questions: readonly MarketingQuestion[];
  /** The features whose posters end the page. */
  related: readonly FeatureSlug[];
  /** The problem, stepped back (`back`), then the answer to it. */
  statement: ReactNode;
  /** The search result's and the browser tab's title, whole. */
  title: string;
};

/** The page's ideas in order; those beside a scene take turns at its left and its right. */
function Ideas({ ideas }: { ideas: FeaturePageContent["ideas"] }) {
  const beside = ideas.filter((idea) => !("section" in idea));

  return ideas.map((idea) =>
    "section" in idea ? (
      <Fragment key={idea.id}>{idea.section}</Fragment>
    ) : (
      <IdeaSection flip={beside.indexOf(idea) % 2 === 1} idea={idea} key={idea.id} />
    ),
  );
}

/**
 * A feature page, and a tool page (whose own box takes the goal box's place): the first screen in the
 * feature's color, the problem in two sentences, a field for each idea, the questions, posters of
 * other features and the closing field.
 */
export async function FeaturePage({
  content,
  slug,
}: {
  content: FeaturePageContent;
  slug: FeatureSlug;
}) {
  const [t, locale, names, tools] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getFeatureNames(),
    getToolNames(),
  ]);

  const name = isToolPage(slug) ? tools[slug].name : names[slug].name;
  const pathname = getFeatureHref(slug);
  const { tone } = FEATURE_LOOKS[slug];

  const jsonLd = [
    breadcrumbJsonLd([
      { name: t("Features"), url: getLocalizedUrl({ href: "/features", language: locale }) },
      { name, url: getLocalizedUrl({ href: pathname, language: locale }) },
    ]),
    faqJsonLd(content.questions),
  ];

  return (
    <PublicPage
      closing={
        <SiteClosing
          example={content.closing}
          mood={content.mood}
          title={content.closingTitle}
          tone={tone}
        />
      }
      ownStart
      pathname={pathname}
      tone={tone}
    >
      <JsonLd items={jsonLd} />
      <PublicViewTracker contentId={slug} page="feature" />

      {content.hero}
      <Say>{content.statement}</Say>

      <Ideas ideas={content.ideas} />

      <MarketingQuestions questions={content.questions} />
      <RelatedPosters slugs={content.related} />
    </PublicPage>
  );
}
