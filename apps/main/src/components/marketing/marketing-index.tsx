import { JsonLd } from "@/components/public/json-ld";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import {
  FEATURE_GROUPS,
  FEATURE_SLUGS,
  type FeatureSlug,
  SOLUTION_SLUGS,
  type SolutionSlug,
  getFeatureHref,
  getSolutionHref,
} from "@/lib/public/marketing-pages";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { FeatureMini } from "./feature-minis";
import { FeatureTile as FeatureMarkTile, SolutionTile } from "./marketing-marks";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getSolutionNames,
  getSolutionPains,
} from "./marketing-names";
import { LastCall, PainQuote } from "./marketing-page";

const INDEX_TITLE_CLASS = "text-display max-w-[12em]";

export async function getSolutionsIndexMetadata(): Promise<Metadata> {
  const [t, language] = await Promise.all([getExtracted("marketing"), lang()]);

  return {
    alternates: getLocalizedAlternates({ href: "/solutions", language }),
    description: t(
      "Exam prep, language learning, a career change, your business, school, or any subject. Tell Zoonk your goal and it builds a plan of short lessons for each day.",
    ),
    title: { absolute: t("Solutions: one plan for whatever you're learning | Zoonk") },
  };
}

export async function getFeaturesIndexMetadata(): Promise<Metadata> {
  const [t, language] = await Promise.all([getExtracted("marketing"), lang()]);

  return {
    alternates: getLocalizedAlternates({ href: "/features", language }),
    description: t(
      "Study plans, short lessons, mistake review, spaced review, mock exams, conversation practice and more. See everything built into a Zoonk plan.",
    ),
    title: { absolute: t("Features: everything your study plan does for you | Zoonk") },
  };
}

const CARD_CLASS =
  "bg-card hover:bg-muted/50 focus-visible:ring-ring/50 flex h-full flex-col rounded-2xl border outline-none focus-visible:ring-[3px]";

async function SolutionCard({
  goal,
  line,
  name,
  pain,
  slug,
}: {
  goal: string;
  line: string;
  name: string;
  pain: string;
  slug: SolutionSlug;
}) {
  const t = await getExtracted("marketing");

  return (
    <li className="min-w-0">
      <Link className={cn(CARD_CLASS, "group/card gap-5 p-5 sm:p-6")} href={getSolutionHref(slug)}>
        <span className="flex items-center gap-3">
          <SolutionTile slug={slug} />
          <span className="min-w-0 flex-1 text-xl font-semibold tracking-[-0.02em] group-hover/card:underline">
            {name}
          </span>
          <ChevronRightIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        </span>

        <PainQuote className="w-full" pain={pain} />

        <span className="text-foreground text-reading font-medium">{line}</span>

        <span className="text-muted-foreground text-compact mt-auto border-t pt-4">
          {t({
            description: "An example goal; {goal} follows “I want to”.",
            message: "I want to {goal}",
            values: { goal },
          })}
        </span>
      </Link>
    </li>
  );
}

export async function SolutionsIndexPage() {
  const [t, locale, names, pains, goals] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getSolutionNames(),
    getSolutionPains(),
    getExampleGoals(),
  ]);

  const title = t("One plan for whatever you're learning.");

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

      <section className={cn(PUBLIC_CONTAINER_CLASS, "pt-8 pb-20 sm:pt-14 lg:pb-28")}>
        <h1 className={INDEX_TITLE_CLASS}>{title}</h1>

        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:mt-14 lg:grid-cols-3 lg:gap-4">
          {SOLUTION_SLUGS.map((slug) => (
            <SolutionCard
              goal={goals[slug]}
              key={slug}
              line={names[slug].line}
              name={names[slug].name}
              pain={pains[slug]}
              slug={slug}
            />
          ))}
        </ul>
      </section>

      <LastCall example={goals["exam-prep"]} />
    </PublicPage>
  );
}

function FeatureCard({
  className,
  line,
  name,
  slug,
}: {
  className?: string;
  line: string;
  name: string;
  slug: FeatureSlug;
}) {
  return (
    <li className={cn("min-w-0", className)}>
      <Link
        className={cn(CARD_CLASS, "group/card gap-5 p-2 pb-5 sm:pb-6")}
        href={getFeatureHref(slug)}
      >
        <span
          aria-hidden="true"
          className="bg-ground flex h-28 items-center justify-center overflow-hidden rounded-xl sm:h-36"
        >
          <span className="flex w-full max-w-[min(16rem,66%)] scale-110 justify-center sm:scale-150">
            <FeatureMini slug={slug} />
          </span>
        </span>
        <span className="flex flex-col gap-2 px-3 sm:px-4">
          <span className="flex items-center gap-3">
            <FeatureMarkTile slug={slug} />
            <span className="min-w-0 flex-1 text-lg font-semibold tracking-[-0.02em] group-hover/card:underline">
              {name}
            </span>
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-5 shrink-0"
            />
          </span>
          <span className="text-foreground text-reading">{line}</span>
        </span>
      </Link>
    </li>
  );
}

export async function FeaturesIndexPage() {
  const [t, locale, names, groups, goals] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getFeatureNames(),
    getFeatureGroupNames(),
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

      <section className={cn(PUBLIC_CONTAINER_CLASS, "pt-8 pb-20 sm:pt-14 lg:pb-28")}>
        <h1 className={INDEX_TITLE_CLASS}>{t("Everything your plan does for you.")}</h1>
        <p className="text-lead mt-5 max-w-[30em]">
          {t("It's all built in. You say your goal, and these show up when you need them.")}
        </p>

        {FEATURE_GROUPS.map((group, groupIndex) => (
          <section aria-labelledby={`group-${group.id}`} className="mt-14 lg:mt-18" key={group.id}>
            <h2 className="text-section" id={`group-${group.id}`}>
              {groups[group.id]}
            </h2>
            <ul
              className={cn(
                "mt-4 grid gap-3 lg:gap-4",
                groupIndex === 0
                  ? "sm:grid-cols-2 lg:grid-cols-4"
                  : "sm:grid-cols-2 lg:grid-cols-6",
              )}
            >
              {group.slugs.map((slug, index) => (
                <FeatureCard
                  className={cn(groupIndex > 0 && (index < 2 ? "lg:col-span-3" : "lg:col-span-2"))}
                  key={slug}
                  line={names[slug].line}
                  name={names[slug].name}
                  slug={slug}
                />
              ))}
            </ul>
          </section>
        ))}
      </section>

      <LastCall example={goals["exam-prep"]} />
    </PublicPage>
  );
}
