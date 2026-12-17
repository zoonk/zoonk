import { UsageDataNotice } from "@/app/[lang]/usage-data-notice";
import { VisitorSummarySeed } from "@/components/learner/learner-summary-seed";
import { GoalTree } from "@/components/marketing/goal-tree";
import { HomeChapters } from "@/components/marketing/home-chapters";
import { em } from "@/components/marketing/index-hero";
import { MarketingNav } from "@/components/marketing/marketing-menus";
import { getSolutionNames } from "@/components/marketing/marketing-names";
import { MarketingSheet } from "@/components/marketing/marketing-sheet";
import { Statement } from "@/components/marketing/site-pieces";
import { GoalForm } from "@/components/public/goal-form";
import { JsonLd } from "@/components/public/json-ld";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PublicBand } from "@/components/public/public-footer";
import { SheetWaysIn } from "@/components/public/public-header";
import { PublicStartBar } from "@/components/public/public-start-bar";
import { PublicTopBar, SiteHomeLink } from "@/components/public/public-top-bar";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { PublicVisitorActions } from "@/components/public/public-visitor-actions";
import { SiteClosing } from "@/components/public/site-closing";
import { StartFreeNote } from "@/components/public/start-free-note";
import { getPathname } from "@/i18n/navigation";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { SOLUTION_SLUGS } from "@/lib/public/marketing-pages";
import { HOME_JSON_LD } from "@/lib/public/structured-data";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { type ReactNode } from "react";
import "@/components/public/public-site.css";

export const ensureStatic = "navigation";

const TITLE_ID = "home-title";
const FORM_ID = "goal";
const NOTE_ID = "goal-note";

/** The statement's ink sentences; the rest of it is faint. */
const ink = (chunks: ReactNode) => <b>{chunks}</b>;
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
 * The owner's clean first screen: one question, the box, and one example goal per solution
 * hanging from it. Below it, the reason to type for a visitor who doesn't yet: the pain in one
 * statement, the three chapters of a learner's life (plan, learn, practice) with the real product,
 * and the tools as a smaller door. Anyone with a session opens Today instead (`proxy.ts`).
 */
export default async function HomePage() {
  const [t, language, goals, solutions] = await Promise.all([
    getExtracted(),
    lang(),
    getExampleGoals(),
    getSolutionNames(),
  ]);

  const locale = getSupportedLocaleFromLanguage(language);
  const example = goals["learn-anything"];

  const examples = SOLUTION_SLUGS.map((slug) => ({
    id: slug,
    kind: solutions[slug].name,
    words: goals[slug],
  }));

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <JsonLd items={HOME_JSON_LD} />
      <PublicViewTracker page="home" />
      <VisitorSummarySeed />
      <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
      <PublicTopBar
        actions={
          <>
            <PublicVisitorActions ownStart />
            <MarketingSheet foot={<SheetWaysIn />} logo={<SiteHomeLink />} />
          </>
        }
        nav={<MarketingNav />}
      />

      <main aria-labelledby={TITLE_ID} className="flex-1 [&:lang(ja)]:[word-break:auto-phrase]">
        <section className="st-hero st-wrap" data-home>
          <h1 className="st-display st-trim" id={TITLE_ID}>
            {t.rich({
              description:
                "The home page's one question. <em> marks the highlighted word, drawn in the accent color. Portuguese says “objetivo” for goal.",
              message: "What’s your <em>goal?</em>",
              values: { em },
            })}
          </h1>

          <GoalForm
            promptOnly
            action={getPathname({ href: "/start", locale })}
            example={example}
            id={FORM_ID}
            noteId={NOTE_ID}
          />

          <GoalTree
            examples={examples}
            formId={FORM_ID}
            label={t("Examples")}
            note={<StartFreeNote />}
            noteId={NOTE_ID}
          />
        </section>

        <Statement>
          {t.rich({
            description:
              "The home page's statement under the first screen. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
            message:
              "<ink>You already know what you want to learn.</ink> What to study first, what to skip and how to tell you’re ready: that’s the hard part. <ink>We do that part.</ink>",
            values: { ink },
          })}
        </Statement>

        <HomeChapters example={example} />
      </main>

      <PublicBand
        closing={<SiteClosing example={example} question={t("So, what’s your goal?")} />}
        pathname="/"
      />

      <PublicStartBar />
    </div>
  );
}
