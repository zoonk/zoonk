import { JsonLd } from "@/components/public/json-ld";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { StartFreeNote } from "@/components/public/start-free-note";
import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { SOLUTION_SLUGS, type SolutionSlug, getSolutionHref } from "@/lib/public/marketing-pages";
import { type PlateName } from "@/lib/public/plate-stills";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { ChevronRightIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { INDEX_NOTE_ID, IndexHero, em } from "./index-hero";
import { getMarketingIndexTitles, getSolutionNames } from "./marketing-names";
import { Plate } from "./site-pieces";
import "@/components/public/public-site.css";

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

const SOLUTION_PLATES: Record<SolutionSlug, PlateName> = {
  "career-change": "solutionsSql",
  "exam-prep": "solutionsMockReview",
  "grow-your-business": "solutionsCustomers",
  "language-learning": "solutionsCall",
  "learn-anything": "solutionsDone",
  "school-and-college": "solutionsUnderstood",
};

async function getSolutionLines(): Promise<Record<SolutionSlug, { alt: string; line: string }>> {
  const t = await getExtracted("marketing");

  return {
    "career-change": {
      alt: t("A lesson step that joins two tables with SQL, and its result."),
      line: t(
        "What the job asks for, in order, minus what you already know. A certificate for each course you finish.",
      ),
    },
    "exam-prep": {
      alt: t("A mock exam’s questions to go over, starting with the one answered wrong."),
      line: t("Everything on your exam in one plan, and a mock exam that shows what to go over."),
    },
    "grow-your-business": {
      alt: t("A lesson step with a chart of where a business’s first customers came from."),
      line: t(
        "One step at a time, with examples from businesses like yours and answers about your own.",
      ),
    },
    "language-learning": {
      alt: t("A practice call about to start, with who you’ll talk to and why."),
      line: t("The words for the situations you’ll be in, and someone to say them to first."),
    },
    "learn-anything": {
      alt: t("A finished lesson, with the Brain Power it earned."),
      line: t("Start from what you’d wonder about and learn it a few minutes at a time."),
    },
    "school-and-college": {
      alt: t("What we understood from a student’s linear algebra lecture notes."),
      line: t("Attach your notes, slides or syllabus, and the plan follows your class."),
    },
  };
}

/** A solution on the rail: its name, the visitor's sentence, what they get, and a real screen. */
async function SolutionRow({
  alt,
  goal,
  line,
  name,
  on,
  slug,
}: {
  alt: string;
  goal: string;
  line: string;
  name: string;
  on: boolean;
  slug: SolutionSlug;
}) {
  const tGoal = await getExtracted("publicGoal");

  return (
    <article aria-labelledby={`solution-${slug}`} className="st-sol" data-on={on || undefined}>
      <div className="st-txt">
        <p className="st-sol-name st-trim">{name}</p>
        <h2 className="st-sol-goal st-trim" id={`solution-${slug}`}>
          <span>{tGoal("I want to")}</span> {goal}.
        </h2>
        <p className="st-lead st-trim">{line}</p>
        <Link className="st-more" href={getSolutionHref(slug)}>
          {name}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>
      <div className="st-pic">
        <Plate alt={alt} name={SOLUTION_PLATES[slug]} />
      </div>
    </article>
  );
}

export async function SolutionsIndexPage() {
  const locale = await getAppLocale();

  const [t, names, goals, lines] = await Promise.all([
    getExtracted("marketing"),
    getSolutionNames(),
    getExampleGoals(),
    getSolutionLines(),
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
      closing={<SiteClosing example={goals["exam-prep"]} mood="neutral" />}
      ownStart
      pathname="/solutions"
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="solution" />

      <IndexHero
        example={goals["exam-prep"]}
        name={t("Solutions")}
        title={t.rich({
          description:
            "The Solutions page's headline: any goal begins with one sentence the visitor types. <em> marks the highlighted phrase.",
          message: "Every goal starts with <em>one sentence.</em>",
          values: { em },
        })}
      >
        {/* One branch from the box down to the rail the six solutions hang from. */}
        <div className="st-branch">
          <i aria-hidden="true" className="st-tree-stem" data-part="top" />
          <i aria-hidden="true" className="st-branch-turn" />
          <i aria-hidden="true" className="st-branch-arc" />
          <p className="st-note st-tree-note" id={INDEX_NOTE_ID}>
            <StartFreeNote />
          </p>
        </div>
      </IndexHero>

      <div className="st-sols st-wrap">
        {SOLUTION_SLUGS.map((slug, index) => (
          <SolutionRow
            alt={lines[slug].alt}
            goal={goals[slug]}
            key={slug}
            line={lines[slug].line}
            name={names[slug].name}
            on={index === 0}
            slug={slug}
          />
        ))}
      </div>
    </PublicPage>
  );
}
