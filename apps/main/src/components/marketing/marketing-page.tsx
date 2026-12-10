import { GoalForm } from "@/components/public/goal-form";
import { JsonLd } from "@/components/public/json-ld";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import {
  DISCLOSURE_ANSWER_CLASS,
  DISCLOSURE_LINK_CLASS,
  PublicDisclosure,
} from "@/components/public/public-disclosure";
import { PublicPage } from "@/components/public/public-page";
import { PublicQuestions } from "@/components/public/public-questions";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { getAppLocale } from "@/i18n/locale";
import { Link, getPathname } from "@/i18n/navigation";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import {
  type FeatureSlug,
  type MarketingSlug,
  getMarketingHref,
  isSolutionSlug,
  isToolSlug,
} from "@/lib/public/marketing-pages";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/public/structured-data";
import { cn } from "@zoonk/ui/lib/utils";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { MarketingMark } from "./marketing-marks";
import { getMarketingHeroes, getMarketingName, getToolNames } from "./marketing-names";
import {
  ExploreFeatures,
  FeatureBeat,
  type MarketingBeat,
  SeeAlso,
  SolutionBeat,
} from "./marketing-sections";
import { HERO_STAGE_CLASS, type MarketingScene, SceneBlock } from "./marketing-stage";

/** `pricing` ends the answer with the way to the prices; no amount is ever written. */
export type MarketingQuestion = { answer: string; id: string; pricing?: boolean; question: string };

export type MarketingPageContent = MarketingScene & {
  beats: readonly MarketingBeat[];
  description: string;
  /** The goal box's example, after "I want to". */
  example: string;
  /**
   * Replaces the hero's stage and caption with one that swaps examples (a solution's example
   * goals), each filling the goal box.
   */
  hero?: ReactNode;
  questions: readonly MarketingQuestion[];
  /** A feature's "See also" cards (three), or a solution's features to explore. */
  related: readonly FeatureSlug[];
  /** Screens a related feature's card shows, by slug, where one is captured. */
  relatedScreens?: Partial<Record<FeatureSlug, string>>;
  /** The search result's and the browser tab's title, whole. */
  title: string;
  /**
   * A free tool's page: the tool's box takes the goal box's place in the hero, over the example
   * stage on a phone, so the page holds one box per screen. The closing band keeps the goal box.
   */
  tool?: ReactNode;
};

export const GOAL_FORM_ID = "goal";

export async function StartSentence({
  example,
  id,
  noteClassName,
}: {
  example: string;
  id: string;
  noteClassName?: string;
}) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return (
    <GoalForm
      action={getPathname({ href: "/start", locale })}
      example={example}
      id={id}
      note={t("Start free, no account needed.")}
      noteClassName={noteClassName}
    />
  );
}

async function PageName({ slug, tool }: { slug: MarketingSlug; tool: boolean }) {
  const [page, tools] = await Promise.all([getMarketingName(slug), getToolNames()]);
  const name = tool && isToolSlug(slug) ? tools[slug] : page.name;

  return (
    <Link
      className="hover:text-foreground text-foreground hit-area relative inline-flex min-h-11 items-center gap-3 text-lg font-medium"
      href={isSolutionSlug(slug) ? "/solutions" : "/features"}
    >
      <MarketingMark size="md" slug={slug} />
      {name}
    </Link>
  );
}

export async function LastCall({ example }: { example: string }) {
  const t = await getExtracted("marketing");

  return (
    <section
      aria-labelledby="last-call-title"
      className="bg-background text-foreground dark:border-y"
      data-slot="ink-band"
    >
      <div className={cn(PUBLIC_CONTAINER_CLASS, "flex flex-col items-center py-24 lg:py-32")}>
        <h2 className="text-headline text-center" id="last-call-title">
          {t("What's your goal?")}
        </h2>
        <div className="max-w-column mt-9 w-full">
          <StartSentence example={example} id="goal-again" noteClassName="text-center" />
        </div>
      </div>
    </section>
  );
}

export async function MarketingPage({
  content,
  slug,
}: {
  content: MarketingPageContent;
  slug: MarketingSlug;
}) {
  const [t, locale, page] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getMarketingName(slug),
  ]);

  const heroes = await getMarketingHeroes(locale);
  const solution = isSolutionSlug(slug);
  const pathname = getMarketingHref(slug);
  const space = getSentenceSpace(locale);

  const jsonLd = [
    breadcrumbJsonLd([
      {
        name: solution ? t("Solutions") : t("Features"),
        url: getLocalizedUrl({ href: solution ? "/solutions" : "/features", language: locale }),
      },
      { name: page.name, url: getLocalizedUrl({ href: pathname, language: locale }) },
    ]),
    faqJsonLd(content.questions),
  ];

  return (
    <PublicPage rootClassName="[&:lang(ja)]:[word-break:auto-phrase]" ownStart pathname={pathname}>
      <JsonLd items={jsonLd} />
      <PublicViewTracker contentId={slug} page={solution ? "solution" : "feature"} />

      <section
        className={cn(
          PUBLIC_CONTAINER_CLASS,
          "grid grid-cols-1 pt-2 pb-16 sm:pt-6 lg:grid-cols-12 lg:items-start lg:gap-x-12 lg:pt-10 lg:pb-24",
        )}
      >
        <div className="min-w-0 lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:pt-6">
          <PageName slug={slug} tool={Boolean(content.tool)} />
          <h1 className="text-display long-words mt-3 text-balance lg:mt-5">
            {heroes[slug].promise}
          </h1>
        </div>

        {content.tool && (
          <div className="mt-6 min-w-0 lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:mt-10">
            {content.tool}
          </div>
        )}

        <div
          className={cn(
            "min-w-0 lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1 lg:mt-0",
            content.tool ? "mt-10" : "mt-6",
          )}
        >
          {content.hero ?? (
            <SceneBlock scene={content} slug={slug} stageClassName={HERO_STAGE_CLASS} />
          )}
        </div>

        {!content.tool && (
          <div className="mt-6 min-w-0 lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:mt-10">
            <StartSentence example={content.example} id={GOAL_FORM_ID} />
          </div>
        )}
      </section>

      {content.beats.map((beat, index) =>
        solution ? (
          <SolutionBeat beat={beat} key={beat.headline} slug={slug} />
        ) : (
          <FeatureBeat beat={beat} first={index === 0} key={beat.headline} slug={slug} />
        ),
      )}

      {solution ? (
        <ExploreFeatures slugs={content.related} />
      ) : (
        <SeeAlso screens={content.relatedScreens} slugs={content.related} />
      )}

      <PublicQuestions id="questions-title">
        {content.questions.map((item, index) => (
          <PublicDisclosure key={item.id} open={index === 0} summary={item.question}>
            <p className={cn(DISCLOSURE_ANSWER_CLASS, "pr-9")}>
              {item.answer}
              {item.pricing && (
                <>
                  {space}
                  <Link className={DISCLOSURE_LINK_CLASS} href="/pricing">
                    {t("See prices")}
                  </Link>
                </>
              )}
            </p>
          </PublicDisclosure>
        ))}
      </PublicQuestions>

      <LastCall example={content.example} />
    </PublicPage>
  );
}
