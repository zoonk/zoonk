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
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { FeatureMini } from "./feature-minis";
import { SolutionMark } from "./marketing-marks";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getSolutionNames,
  getSolutionPains,
} from "./marketing-names";
import { LastCall } from "./marketing-page";

const INDEX_TITLE_CLASS = "text-display max-w-[12em]";

export async function getSolutionsIndexMetadata(): Promise<Metadata> {
  const [t, language] = await Promise.all([getExtracted(), lang()]);

  return {
    alternates: getLocalizedAlternates({ href: "/solutions", language }),
    description: t(
      "Exam prep, language learning, a career change, your business, school, or any subject. Tell Zoonk your goal and it builds a plan of short lessons for each day.",
    ),
    title: { absolute: t("Solutions: one plan for whatever you're learning | Zoonk") },
  };
}

export async function getFeaturesIndexMetadata(): Promise<Metadata> {
  const [t, language] = await Promise.all([getExtracted(), lang()]);

  return {
    alternates: getLocalizedAlternates({ href: "/features", language }),
    description: t(
      "Study plans, short lessons, mistake review, spaced review, mock exams, conversation practice and more. See everything built into a Zoonk plan.",
    ),
    title: { absolute: t("Features: everything your study plan does for you | Zoonk") },
  };
}

async function SolutionRow({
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
  const t = await getExtracted();

  return (
    <li className="border-b">
      <Link
        className="group/row focus-visible:ring-ring/50 grid gap-x-12 gap-y-4 rounded-lg py-8 outline-none focus-visible:ring-[3px] lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:items-end lg:py-10"
        href={getSolutionHref(slug)}
      >
        <span className="flex min-w-0 flex-col gap-3">
          <span className="text-headline text-muted-foreground">
            {t({
              description:
                "Wraps a sentence a visitor might say in your language's quotation marks, such as “…” or « … ».",
              message: "“{quote}”",
              values: { quote: pain },
            })}
          </span>
          <span className="flex items-center gap-2 text-xl font-semibold tracking-[-0.02em] group-hover/row:underline sm:text-2xl">
            <SolutionMark className="size-5 text-current" slug={slug} />
            {name}
            <ChevronRightIcon aria-hidden="true" className="text-muted-foreground size-5" />
          </span>
        </span>
        <span className="flex min-w-0 flex-col items-start gap-2.5 lg:pb-1">
          <span className="text-muted-foreground text-reading">{line}</span>
          <span className={cn(CHIP_CLASS, "h-auto min-h-5.5 py-1 leading-4 whitespace-normal")}>
            {t({
              description: "An example goal; {goal} follows “I want to”.",
              message: "I want to {goal}",
              values: { goal },
            })}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Which of these is me: each solution led by what people say, its name the way in. */
export async function SolutionsIndexPage() {
  const [t, locale, names, pains, goals] = await Promise.all([
    getExtracted(),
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
    <PublicPage className="[&:lang(ja)]:[word-break:auto-phrase]" ownStart pathname="/solutions">
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="solution" />

      <section className={cn(PUBLIC_CONTAINER_CLASS, "pt-8 pb-20 sm:pt-14 lg:pb-28")}>
        <h1 className={INDEX_TITLE_CLASS}>{title}</h1>

        <ul className="mt-12 flex flex-col border-t lg:mt-16">
          {SOLUTION_SLUGS.map((slug) => (
            <SolutionRow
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

const TILE_CLASS =
  "group/tile bg-muted/60 hover:bg-muted focus-visible:ring-ring/50 flex min-h-36 flex-col justify-between gap-6 rounded-xl p-5 sm:min-h-48 sm:gap-8 outline-none focus-visible:ring-[3px] sm:p-6";

function FeatureTile({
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
    <li className={className}>
      <Link className={TILE_CLASS} href={getFeatureHref(slug)}>
        <span aria-hidden="true" className="flex min-h-12 items-center">
          <FeatureMini slug={slug} />
        </span>
        <span className="flex items-end gap-3">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-base font-semibold">{name}</span>
            <span className="text-muted-foreground text-compact">{line}</span>
          </span>
          <ChevronRightIcon
            aria-hidden="true"
            className="text-muted-foreground mb-0.5 size-4 shrink-0"
          />
        </span>
      </Link>
    </li>
  );
}

/** What a plan does: each feature as a tile topped by a small drawing of itself. */
export async function FeaturesIndexPage() {
  const [t, locale, names, groups, goals] = await Promise.all([
    getExtracted(),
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
    <PublicPage className="[&:lang(ja)]:[word-break:auto-phrase]" ownStart pathname="/features">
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
                "mt-4 grid gap-2",
                groupIndex === 0
                  ? "sm:grid-cols-2 lg:grid-cols-4"
                  : "sm:grid-cols-2 lg:grid-cols-6",
              )}
            >
              {group.slugs.map((slug, index) => (
                <FeatureTile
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
