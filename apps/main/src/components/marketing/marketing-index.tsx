import { JsonLd } from "@/components/public/json-ld";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { SOLUTION_PLAN_SCREENS } from "@/lib/public/demo-screens";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import {
  FEATURE_GROUPS,
  FEATURE_SLUGS,
  type FeatureSlug,
  LARGE_FEATURES,
  SOLUTION_SLUGS,
  type SolutionSlug,
  getFeatureHref,
  getSolutionHref,
} from "@/lib/public/marketing-pages";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { TryChip } from "./example-chips";
import { FeatureCard, HueScope } from "./feature-links";
import { MarketingMark } from "./marketing-marks";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getMarketingIndexTitles,
  getSolutionNames,
} from "./marketing-names";
import { GOAL_FORM_ID, LastCall, StartSentence } from "./marketing-page";
import { MarketingStill } from "./marketing-still";

/** A group's two large cards lead its grid; the rest keep the menu's order. */
function byCardSize(first: FeatureSlug, second: FeatureSlug): number {
  return Number(LARGE_FEATURES.has(second)) - Number(LARGE_FEATURES.has(first));
}

const INDEX_TITLE_CLASS = "text-display long-words max-w-[14em] text-balance";

export async function getSolutionsIndexMetadata(): Promise<Metadata> {
  const language = await lang();

  const [t, titles] = await Promise.all([
    getExtracted("marketing"),
    getMarketingIndexTitles(language),
  ]);

  return {
    alternates: getLocalizedAlternates({ href: "/solutions", language }),
    description: t(
      "Exam prep, language learning, a career change, your business, school, or any subject. Tell Zoonk your goal and it builds a plan of short lessons, a few at a time.",
    ),
    openGraph: getPageShareCardImage({
      alt: titles.solutions,
      href: "/solutions",
      locale: language,
    }),
    title: { absolute: t("Solutions: one plan for whatever you're learning | Zoonk") },
  };
}

export async function getFeaturesIndexMetadata(): Promise<Metadata> {
  const language = await lang();

  const [t, titles] = await Promise.all([
    getExtracted("marketing"),
    getMarketingIndexTitles(language),
  ]);

  return {
    alternates: getLocalizedAlternates({ href: "/features", language }),
    description: t(
      "Study plans, short lessons, mistake review, spaced review, mock exams, conversation practice and more. See everything built into a Zoonk plan.",
    ),
    openGraph: getPageShareCardImage({ alt: titles.features, href: "/features", locale: language }),
    title: { absolute: t("Features: everything your study plan does for you | Zoonk") },
  };
}

/** An index page's first screen: its question and the goal box, so the page's one action comes first. */
function IndexHero({ example, title }: { example: string; title: string }) {
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
      <h1 className={cn(INDEX_TITLE_CLASS, "lg:col-span-6")}>{title}</h1>
      <div className="min-w-0 lg:col-span-6">
        <StartSentence example={example} id={GOAL_FORM_ID} />
      </div>
    </div>
  );
}

async function SolutionCard({
  goal,
  line,
  name,
  slug,
}: {
  goal: string;
  line: string;
  name: string;
  slug: SolutionSlug;
}) {
  const t = await getExtracted("marketing");

  return (
    <li className="relative flex min-w-0 flex-col gap-3">
      <HueScope slug={slug}>
        <span
          className="bg-stage contrast-more:ring-border relative flex aspect-4/3 items-start justify-center overflow-hidden rounded-2xl px-6 pt-6 contrast-more:ring-1 contrast-more:ring-inset"
          data-slot="marketing-stage"
        >
          <span
            className="bg-background w-full max-w-80 overflow-hidden rounded-t-lg shadow-lg dark:ring-1 dark:ring-white/10"
            data-slot="product-frame"
          >
            <MarketingStill
              alt={line}
              screen={SOLUTION_PLAN_SCREENS[slug]}
              sizes="(min-width: 64rem) 22rem, (min-width: 40rem) 45vw, 90vw"
            />
          </span>
        </span>
      </HueScope>

      <span className="flex items-center gap-3">
        <MarketingMark size="sm" slug={slug} />
        <Link
          className="long-words focus-visible:after:ring-ring/50 text-lg font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-2xl hover:underline focus-visible:after:ring-[3px]"
          href={getSolutionHref(slug)}
          prefetch
        >
          {name}
        </Link>
      </span>
      <span className="text-muted-foreground text-reading -mt-1">{line}</span>

      <TryChip
        className="relative z-10 me-auto mt-auto"
        formId={GOAL_FORM_ID}
        label={t({
          description: "Before an example goal on a chip that writes it into the goal box.",
          message: "Try:",
        })}
        words={goal}
      />
    </li>
  );
}

export async function SolutionsIndexPage() {
  const locale = await getAppLocale();

  const [t, names, titles, goals] = await Promise.all([
    getExtracted("marketing"),
    getSolutionNames(),
    getMarketingIndexTitles(locale),
    getExampleGoals(),
  ]);

  const jsonLd = itemListJsonLd({
    items: SOLUTION_SLUGS.map((slug) => ({
      name: names[slug].name,
      url: getLocalizedUrl({ href: getSolutionHref(slug), language: locale }),
    })),
    name: t("Solutions"),
    url: getLocalizedUrl({ href: "/solutions", language: locale }),
  });

  return (
    <PublicPage
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
      ownStart
      pathname="/solutions"
    >
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="solution" />

      <section className={cn(PUBLIC_CONTAINER_CLASS, "pt-6 pb-20 sm:pt-12 lg:pb-28")}>
        <IndexHero example={goals["exam-prep"]} title={titles.solutions} />

        <ul className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3">
          {SOLUTION_SLUGS.map((slug) => (
            <SolutionCard
              goal={goals[slug]}
              key={slug}
              line={names[slug].line}
              name={names[slug].name}
              slug={slug}
            />
          ))}
        </ul>
      </section>

      <LastCall example={goals["exam-prep"]} />
    </PublicPage>
  );
}

export async function FeaturesIndexPage() {
  const locale = await getAppLocale();

  const [t, names, groups, titles, goals] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getFeatureGroupNames(),
    getMarketingIndexTitles(locale),
    getExampleGoals(),
  ]);

  const jsonLd = itemListJsonLd({
    items: FEATURE_SLUGS.map((slug) => ({
      name: names[slug].name,
      url: getLocalizedUrl({ href: getFeatureHref(slug), language: locale }),
    })),
    name: t("Features"),
    url: getLocalizedUrl({ href: "/features", language: locale }),
  });

  return (
    <PublicPage rootClassName="[&:lang(ja)]:[word-break:auto-phrase]" ownStart pathname="/features">
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="feature" />

      <section className={cn(PUBLIC_CONTAINER_CLASS, "pt-6 pb-20 sm:pt-12 lg:pb-28")}>
        <IndexHero example={goals["exam-prep"]} title={titles.features} />

        {FEATURE_GROUPS.map((group) => (
          <section aria-labelledby={`group-${group.id}`} className="mt-16 lg:mt-24" key={group.id}>
            <h2 className="text-headline" id={`group-${group.id}`}>
              {groups[group.id]}
            </h2>
            <ul className="mt-6 grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-12 lg:gap-x-6">
              {group.slugs.toSorted(byCardSize).map((slug, index, sorted) => {
                const large = LARGE_FEATURES.has(slug);
                const compacts = sorted.filter((item) => !LARGE_FEATURES.has(item));
                const pair = compacts.length === 2;
                const lastOdd = !large && compacts.length % 2 === 1 && index === sorted.length - 1;

                return (
                  <FeatureCard
                    className={cn(
                      large || pair ? "sm:col-span-2 lg:col-span-6" : "lg:col-span-4",
                      lastOdd && "sm:max-lg:col-span-2",
                    )}
                    key={slug}
                    size={large || pair ? "large" : "compact"}
                    slug={slug}
                    wideOnPhone={lastOdd}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </section>

      <LastCall example={goals["exam-prep"]} />
    </PublicPage>
  );
}
