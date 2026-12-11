import { UsageDataNotice } from "@/app/[lang]/usage-data-notice";
import { VisitorSummarySeed } from "@/components/learner/learner-summary-seed";
import { SolutionMark } from "@/components/marketing/marketing-marks";
import { GoalForm } from "@/components/public/goal-form";
import { JsonLd } from "@/components/public/json-ld";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PageStartMark } from "@/components/public/page-start";
import { FooterLine } from "@/components/public/public-footer";
import { PublicNavLinks } from "@/components/public/public-nav-links";
import { PublicStartBar } from "@/components/public/public-start-bar";
import { PublicTopBar } from "@/components/public/public-top-bar";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { PublicVisitorActions } from "@/components/public/public-visitor-actions";
import { getPathname } from "@/i18n/navigation";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { SOLUTION_SLUGS } from "@/lib/public/marketing-pages";
import { HOME_JSON_LD } from "@/lib/public/structured-data";
import { cn } from "@zoonk/ui/lib/utils";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

export const ensureStatic = "navigation";

const TITLE_ID = "home-title";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  const language = await lang();

  return {
    alternates: getLocalizedAlternates({ href: "/", language }),
    description: t({
      description: "The home page's description for search results.",
      message:
        "Say what you want to learn or pass: an exam, a language, a new career, your business. Zoonk builds a plan of short lessons and gives you a few at a time. Start free, no account needed.",
    }),
    title: {
      absolute: t({
        description: "The home page's title in search results and the browser tab.",
        message: "Zoonk: tell us your goal, get your study plan",
      }),
    },
  };
}

/**
 * One question, the sentence that answers it and one example for each kind of goal: everything
 * else is a word away in the header. Anyone with a session opens Today instead (`proxy.ts`).
 */
export default async function HomePage() {
  const [t, language, goals] = await Promise.all([getExtracted(), lang(), getExampleGoals()]);
  const locale = getSupportedLocaleFromLanguage(language);
  const startPath = getPathname({ href: "/start", locale });

  const examples = SOLUTION_SLUGS.map((slug) => ({
    id: slug,
    mark: <SolutionMark slug={slug} />,
    words: goals[slug],
  }));

  // Clipped like every public page, so the bar's last button doesn't scroll the page sideways.
  return (
    <>
      <PageStyles file="[lang]/(home)/page.tsx" />
      <div className="flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
        <JsonLd items={HOME_JSON_LD} />
        <PublicViewTracker page="home" />
        <VisitorSummarySeed />
        <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
        <PublicTopBar actions={<PublicVisitorActions ownStart />} nav={<PublicNavLinks />} />

        <main
          aria-labelledby={TITLE_ID}
          className={cn(
            PUBLIC_CONTAINER_CLASS,
            "flex flex-1 flex-col justify-center pt-10 pb-16 sm:pt-6 lg:pb-32 [&:lang(ja)]:[word-break:auto-phrase]",
          )}
        >
          <div className="max-w-column mx-auto w-full">
            <h1 className="text-headline text-center" id={TITLE_ID}>
              {t({
                description: "The home page's one question. Portuguese says “objetivo” for goal.",
                message: "What's your goal?",
              })}
            </h1>

            <div className="mt-7">
              <GoalForm
                action={startPath}
                example={t({
                  description:
                    "Example placeholder in the home goal box after ‘I want to’. It should start with a verb that completes the sentence.",
                  message: "learn to draw portraits",
                })}
                examples={examples}
                id="goal"
                note={t("Start free, no account needed.")}
                noteClassName="text-center sm:text-end"
              />
            </div>
          </div>
        </main>

        <footer className={cn(PUBLIC_CONTAINER_CLASS, "text-muted-foreground text-sm")}>
          {/* A phone's start bar would cover the footer's line. */}
          <PageStartMark />
          <div className="pb-4">
            <FooterLine centered pathname="/" />
          </div>
        </footer>

        <PublicStartBar />
      </div>
    </>
  );
}
