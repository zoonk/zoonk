import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { SOLUTION_SLUGS, type SolutionSlug, getSolutionHref } from "@/lib/public/marketing-pages";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { SOLUTION_LOOKS } from "@/lib/public/tones";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { type ReactNode } from "react";
import { HeroGoal } from "./hero-goal";
import { getMarketingIndexTitles, getSolutionNames } from "./marketing-names";
import { Cast, GoalWords, Piece, Prop } from "./poster-art";
import "@/components/public/public-site.css";
import "@/components/public/public-solutions.css";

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
    title: { absolute: t("Solutions: one plan for whatever you’re learning | Zoonk") },
  };
}

type SolutionPosterContent = { line: string; scene: ReactNode };

async function getSolutionPosters(): Promise<Record<SolutionSlug, SolutionPosterContent>> {
  const t = await getExtracted("marketing");

  return {
    "career-change": {
      line: t("What the job asks for, in order, minus what you already know."),
      scene: (
        <Scene height={740} phone={520}>
          <Piece
            alt={t("A lesson step that joins two tables with SQL, and its result.")}
            at={[190, 70, 400, 3]}
            name="lessonSql"
            phone={[45, 20, 310, 2]}
          />
          <Prop at={[-70, 350, 285, -8]} layer={4} name="data-science" phone={[250, 330, 135, 8]} />
        </Scene>
      ),
    },
    "exam-prep": {
      line: t("Everything on your exam in one plan, and a mock exam that shows what to go over."),
      scene: (
        <Scene height={740} phone={590}>
          <Piece
            alt={t("A lesson on averages: three friends share their stickers equally.")}
            at={[190, 70, 400, 3]}
            name="lessonAverage"
            phone={[45, 90, 310, 2]}
          />
          <Cast at={[-25, 420, 250, -6]} layer={4} name="zu-think" phone={[5, -5, 128, -6]} />
        </Scene>
      ),
    },
    "grow-your-business": {
      line: t("One step at a time, with examples from businesses like yours."),
      scene: (
        <Scene height={740} phone={590}>
          <Piece
            alt={t("A lesson on word of mouth: columns of people that double with every round.")}
            at={[40, 70, 400, -3]}
            name="lessonWordOfMouth"
            phone={[30, 90, 310, -2]}
          />
          <Prop at={[385, 450, 220, 8]} layer={4} name="economics" phone={[245, 0, 130, 8]} />
        </Scene>
      ),
    },
    "language-learning": {
      line: t("The words for the situations you’ll be in, and someone to say them to first."),
      scene: (
        <Scene height={740} phone={520}>
          <Piece
            alt={t({
              description: "The landlord in the picture is a woman, Emma or Lucía.",
              message:
                "A practice call with a landlord about a flat, and the learner’s turn to speak.",
            })}
            at={[10, 70, 420, -2]}
            name="call"
            phone={[25, 20, 320, -2]}
          />
          <Cast at={[385, 420, 240, 8]} layer={4} name="zu-wow" phone={[240, 310, 150, 8]} />
        </Scene>
      ),
    },
    "learn-anything": {
      line: t("Start from what you’d wonder about and learn it a few minutes at a time."),
      scene: (
        <Scene height={740} phone={560}>
          <Piece
            alt={t("A lesson on sound waves: two waves that cancel out, and why nothing is left.")}
            at={[10, 100, 450, -3]}
            name="lessonWaves"
            phone={[25, 100, 325, -2]}
          />
          <Prop
            at={[352, 392, 290, 8]}
            layer={4}
            name="quantum-physics"
            phone={[225, -20, 160, 8]}
          />
        </Scene>
      ),
    },
    "school-and-college": {
      line: t("Attach your notes, slides or syllabus, and the plan follows your class."),
      scene: (
        <Scene height={740} phone={520}>
          <Piece
            alt={t("What we understood from a student’s linear algebra lecture notes.")}
            at={[190, 80, 410, 3]}
            name="understoodSchool"
            phone={[45, 20, 310, 2]}
          />
          <Prop
            at={[-50, 390, 265, -10]}
            layer={4}
            name="creative-writing"
            phone={[-10, 320, 150, -10]}
          />
        </Scene>
      ),
    },
  };
}

/** A solution as a poster as wide as the page, titled with a goal like the visitor's own: all of it is the link. */
function SolutionPoster({
  flip,
  goal,
  line,
  name,
  scene,
  slug,
}: SolutionPosterContent & { flip: boolean; goal: string; name: string; slug: SolutionSlug }) {
  const id = `solution-${slug}`;

  return (
    <Field aria-labelledby={id} clip tone={SOLUTION_LOOKS[slug].tone}>
      <div className="st-wrap st-beside st-solution" data-flip={flip || undefined}>
        <div className="st-words">
          <Headline id={id}>
            <GoalWords goal={goal} />
          </Headline>
          <p className="st-lead">{line}</p>
          <Link className="st-button st-solution-link" href={getSolutionHref(slug)}>
            {name}
          </Link>
        </div>
        {scene}
      </div>
    </Field>
  );
}

export async function SolutionsIndexPage() {
  const [t, locale, names, goals, posters] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getSolutionNames(),
    getExampleGoals(),
    getSolutionPosters(),
  ]);

  const example = goals["exam-prep"];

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
      closing={
        <SiteClosing
          example={example}
          mood="neutral"
          title={t.rich({
            description:
              "The Solutions page's last question, after six people's goals: what is the visitor's own? <em> marks the part on its own line.",
            message: "So, what’s <em>yours?</em>",
            values: { em },
          })}
        />
      }
      ownStart
      pathname="/solutions"
      tone="paper"
    >
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="solution" />

      <CenterHero
        height={690}
        phone={640}
        size="hero"
        title={t.rich({
          description:
            "The Solutions page's headline: any goal begins with one sentence the visitor types. <em> marks the highlighted phrase.",
          message: "Every goal starts with <em>one sentence.</em>",
          values: { em },
        })}
        tone="paper"
      >
        <HeroGoal example={example} examples={SOLUTION_SLUGS.map((slug) => goals[slug])} />
      </CenterHero>

      {SOLUTION_SLUGS.map((slug, index) => (
        <SolutionPoster
          flip={index % 2 === 1}
          goal={goals[slug]}
          key={slug}
          line={posters[slug].line}
          name={names[slug].name}
          scene={posters[slug].scene}
          slug={slug}
        />
      ))}
    </PublicPage>
  );
}
