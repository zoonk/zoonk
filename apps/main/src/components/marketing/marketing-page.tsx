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
import { type MarketingSlug, getMarketingHref, isSolutionSlug } from "@/lib/public/marketing-pages";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/public/structured-data";
import { cn } from "@zoonk/ui/lib/utils";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { FeatureTile, SolutionTile } from "./marketing-marks";
import { getFeatureNames, getSolutionNames } from "./marketing-names";

type MarketingBeat = {
  art: ReactNode;
  body: string;
  fix: string;
  link?: { label: string; slug: MarketingSlug };
  pain: string;
};

/** `pricing` ends the answer with the way to the prices; no amount is ever written. */
export type MarketingQuestion = { answer: string; id: string; pricing?: boolean; question: string };

export type MarketingPageContent = {
  art: ReactNode;
  beats: readonly MarketingBeat[];
  description: string;
  example: string;
  lead: string;
  /** The page's name and promise in ink, with the words people search for. */
  promise: string;
  pain: string;
  questions: readonly MarketingQuestion[];
  siblings: { slugs: readonly MarketingSlug[]; title: string };
  /** The search result's and the browser tab's title, whole. */
  title: string;
};

const PROMISE_TITLE_CLASS =
  "long-words text-[2.5rem] leading-[2.75rem] max-[22.5rem]:text-[2.125rem] max-[22.5rem]:leading-[2.375rem] font-semibold tracking-[-0.04em] text-balance sm:text-[3.5rem] sm:leading-[3.75rem] xl:text-[4rem] xl:leading-[4.25rem]";

/**
 * What a visitor might say, drawn as their message: soft pink says it's the problem, and the
 * heading under it in ink is how the plan fixes it.
 */
export async function PainQuote({
  className,
  pain,
  size = "md",
}: {
  className?: string;
  pain: string;
  size?: "lg" | "md";
}) {
  const t = await getExtracted("marketing");

  return (
    <p
      className={cn(
        "bg-destructive/10 text-foreground w-fit max-w-full rounded-2xl rounded-es-sm font-medium tracking-[-0.01em] text-pretty",
        "contrast-more:inset-ring-destructive contrast-more:bg-transparent contrast-more:inset-ring",
        size === "lg"
          ? "px-4 py-2.5 text-lg leading-7 sm:px-5 sm:py-3 sm:text-xl sm:leading-8"
          : "px-3.5 py-2 text-base leading-6 sm:text-lg sm:leading-7",
        className,
      )}
    >
      {t({
        description:
          "Wraps a sentence a visitor might say in your language's quotation marks, such as “…” or « … ».",
        message: "“{quote}”",
        values: { quote: pain },
      })}
    </p>
  );
}

async function Breadcrumb({ name, slug }: { name: string; slug: MarketingSlug }) {
  const t = await getExtracted("marketing");
  const solution = isSolutionSlug(slug);

  return (
    <nav aria-label={t("Breadcrumb")}>
      <ol className="text-muted-foreground flex items-center gap-1.5 text-sm font-medium">
        <li>
          <Link
            className="hover:text-foreground hit-area relative"
            href={solution ? "/solutions" : "/features"}
          >
            {solution ? t("Solutions") : t("Features")}
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRightIcon className="size-3.5" />
        </li>
        <li aria-current="page" className="text-foreground">
          {name}
        </li>
      </ol>
    </nav>
  );
}

async function StartSentence({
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

function Art({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("min-w-0 select-none", className)}>
      {children}
    </div>
  );
}

function Beat({ band, beat }: { band: boolean; beat: MarketingBeat }) {
  return (
    <section className={cn(band && "bg-ground")}>
      <div
        className={cn(
          PUBLIC_CONTAINER_CLASS,
          "grid gap-10 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-20 lg:py-30",
        )}
      >
        <div className="min-w-0">
          <PainQuote pain={beat.pain} />
          <h2 className="text-headline mt-4 lg:mt-5">{beat.fix}</h2>
          <p className="text-lead mt-4 max-w-[30em] lg:mt-5">{beat.body}</p>
          {beat.link && (
            <Link
              className="hover:text-muted-foreground text-reading mt-4 inline-flex min-h-11 items-center gap-1 font-medium underline underline-offset-4"
              href={getMarketingHref(beat.link.slug)}
              prefetch
            >
              {beat.link.label}
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>

        <Art className="mx-auto w-full max-w-136 lg:ms-auto lg:me-0">{beat.art}</Art>
      </div>
    </section>
  );
}

async function getMarketingName(slug: MarketingSlug) {
  if (isSolutionSlug(slug)) {
    const names = await getSolutionNames();
    return names[slug];
  }

  const names = await getFeatureNames();
  return names[slug];
}

async function SiblingRows({ slugs }: { slugs: readonly MarketingSlug[] }) {
  const [solutions, features] = await Promise.all([getSolutionNames(), getFeatureNames()]);

  return (
    <ul className="grid border-t sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
      {slugs.map((slug) => {
        const solution = isSolutionSlug(slug);
        const { line, name } = solution ? solutions[slug] : features[slug];

        return (
          <li className="border-b" key={slug}>
            <Link
              className="group/row hover:bg-muted/60 focus-visible:ring-ring/50 -mx-2 flex min-h-16 items-center gap-3 rounded-lg px-2 py-3 outline-none focus-visible:ring-[3px]"
              href={getMarketingHref(slug)}
              prefetch
            >
              {solution ? <SolutionTile slug={slug} /> : <FeatureTile slug={slug} />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm leading-5 font-medium">{name}</span>
                <span className="text-muted-foreground text-compact">{line}</span>
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="text-muted-foreground size-4 shrink-0"
              />
            </Link>
          </li>
        );
      })}
    </ul>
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
          "grid grid-cols-1 pt-4 pb-20 sm:pt-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:items-center lg:gap-x-16 lg:pb-28",
        )}
      >
        <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:self-end">
          <Breadcrumb name={page.name} slug={slug} />
          <PainQuote className="mt-6 lg:mt-8" pain={content.pain} size="lg" />
          <h1 className={cn(PROMISE_TITLE_CLASS, "mt-4 lg:mt-5")}>{content.promise}</h1>
        </div>

        <Art className="order-last mt-14 lg:order-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
          {content.art}
        </Art>

        <div className="mt-9 min-w-0 lg:col-start-1 lg:row-start-2 lg:mt-7 lg:self-start">
          <p className="text-lead max-w-[31em]">{content.lead}</p>
          <div className="mt-7 max-w-148 lg:mt-9">
            <StartSentence example={content.example} id="goal" />
          </div>
        </div>
      </section>

      {content.beats.map((beat, index) => (
        <Beat band={index % 2 === 0} beat={beat} key={beat.fix} />
      ))}

      <section
        aria-labelledby="siblings-title"
        className={cn(content.beats.length % 2 === 0 && "bg-ground")}
      >
        <div className={cn(PUBLIC_CONTAINER_CLASS, "py-20 lg:py-28")}>
          <h2 className="text-headline max-w-[16em]" id="siblings-title">
            {content.siblings.title}
          </h2>
          <div className="mt-10">
            <SiblingRows slugs={content.siblings.slugs} />
          </div>
        </div>
      </section>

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
