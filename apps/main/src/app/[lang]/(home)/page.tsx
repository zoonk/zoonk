import { AfterSection } from "@/components/marketing/after-section";
import { AppBanner } from "@/components/marketing/app-download/app-banner";
import { CostSection } from "@/components/marketing/cost-section";
import { HeroGoal } from "@/components/marketing/hero-goal";
import { HomeHeroPieces } from "@/components/marketing/home-hero";
import { PlaySection } from "@/components/marketing/home-play";
import { ProblemsSection } from "@/components/marketing/home-problems";
import { MarketingNav } from "@/components/marketing/marketing-menus";
import { MarketingQuestions } from "@/components/marketing/marketing-questions";
import { MarketingSheet } from "@/components/marketing/marketing-sheet";
import { getHomeQuestions } from "@/components/marketing/pages/shared-questions";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PublicBand } from "@/components/public/public-footer";
import { SheetWaysIn } from "@/components/public/public-header";
import { PublicStartBar } from "@/components/public/public-start-bar";
import { PublicTopBar, SiteHomeLink } from "@/components/public/public-top-bar";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { PublicVisitorActions } from "@/components/public/public-visitor-actions";
import { SiteClosing } from "@/components/public/site-closing";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { HOME_JSON_LD } from "@/lib/public/structured-data";
import { VisitorSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";
import { UsageDataNotice } from "@zoonk/learner-web/components/usage-data/usage-data-notice";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import "@/components/public/public-site.css";
import "@/components/public/public-home.css";
import "@/components/public/public-play.css";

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
 * The home page as a stack of posters: the goal box among the lessons' drawings, the problems we
 * solve with our answer to each, a lesson to play with, what happens after one, what it costs, then
 * what a visitor still asks. Anyone with a session opens Learn instead (`page-routes.ts`).
 */
export default async function HomePage() {
  const [t, goals, questions] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getHomeQuestions(),
  ]);

  const example = goals["language-learning"];

  const examples = [
    example,
    goals["exam-prep"],
    goals["learn-anything"],
    goals["career-change"],
    goals["school-and-college"],
    goals["grow-your-business"],
  ];

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <JsonLd items={[...HOME_JSON_LD, faqJsonLd(questions)]} />
      <PublicViewTracker page="home" />
      <VisitorSummarySeed />
      <AppBanner className={PUBLIC_CONTAINER_CLASS} />
      <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
      <PublicTopBar
        actions={
          <>
            <PublicVisitorActions ownStart />
            <MarketingSheet foot={<SheetWaysIn />} logo={<SiteHomeLink />} />
          </>
        }
        nav={<MarketingNav />}
        tone="blue"
      />

      <main aria-labelledby={TITLE_ID} className="flex-1 [&:lang(ja)]:[word-break:auto-phrase]">
        <CenterHero
          behind={<HomeHeroPieces />}
          foot={375}
          height={940}
          id={TITLE_ID}
          lead={t({
            description:
              "The home page, under its headline: the four problems Zoonk solves, in everyday words. Never a promise that somebody will pass or get the job.",
            message: "To pass an exam, speak a language, change jobs or learn something new.",
          })}
          title={t.rich({
            description:
              "The home page's headline: what a visitor brings, then what Zoonk does for them, in the same rhythm. <em> marks the part on its own line, which has to stay short. Portuguese says “objetivo” for goal.",
            message: "You set the goal. <em>We plan the lessons.</em>",
            values: { em },
          })}
          tone="blue"
        >
          <HeroGoal example={example} examples={examples} />
        </CenterHero>
        <ProblemsSection />
        <PlaySection />
        <AfterSection />
        <CostSection />
        <MarketingQuestions questions={questions} />
      </main>

      <PublicBand
        closing={
          <SiteClosing
            example={example}
            examples={examples}
            title={t.rich({
              description:
                "The home page's last question, over the goal box. <em> marks the part on its own line. Portuguese says “objetivo” for goal.",
              message: "So, what’s <em>your goal?</em>",
              values: { em },
            })}
          />
        }
        pathname="/"
      />

      <PublicStartBar />
    </div>
  );
}
