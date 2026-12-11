import { JsonLd } from "@/components/public/json-ld";
import {
  DISCLOSURE_ANSWER_CLASS,
  DISCLOSURE_LINK_CLASS,
  PublicDisclosure,
} from "@/components/public/public-disclosure";
import { PublicPage } from "@/components/public/public-page";
import { PublicQuestions } from "@/components/public/public-questions";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import {
  type FeatureSlug,
  type SolutionSlug,
  getFeatureHref,
  getSolutionHref,
} from "@/lib/public/marketing-pages";
import { type PlateName } from "@/lib/public/plate-stills";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/public/structured-data";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { cn } from "@zoonk/ui/lib/utils";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { ChevronRightIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { type ReactNode } from "react";
import { Cell, type CellSpan } from "./feature-cells";
import { GoalTree } from "./goal-tree";
import { INDEX_NOTE_ID, IndexHero } from "./index-hero";
import { getFeatureNames, getSolutionNames } from "./marketing-names";
import { type MarketingQuestion } from "./pages/shared-questions";
import { Chapter, Plate, SectionNumber, Statement } from "./site-pieces";

/** One of a solution page's four ideas: its label, its headline, one sentence and the feature it leads to. */
type SolutionIdea = {
  feature: FeatureSlug;
  headline: string;
  label: string;
  lead: string;
  /** The scene beside the words: what the learner did, then what they got. */
  scene: ReactNode;
};

/** A cell under "Also in your plan": a feature, its line and the real screen that shows it. */
type SolutionCell = {
  alt: string;
  /** A card-like screen (a certificate, a setting) sits in the middle of a taller row's plate. */
  center?: boolean;
  feature: FeatureSlug;
  plate: PlateName;
  what: string;
};

export type SolutionContent = {
  /** A third of the row each for three cells, half for two. */
  also: { cells: readonly SolutionCell[]; span: CellSpan };
  description: string;
  /** Four goals from different lives, the first one in the goal box: the solution's own example. */
  examples: readonly [string, string, string, string];
  ideas: readonly [SolutionIdea, SolutionIdea, SolutionIdea, SolutionIdea];
  /** Zu's face on the closing band. */
  mood: BuddyExpression;
  /** The H1, with its one highlighted phrase in `<em>`. */
  promise: ReactNode;
  questions: readonly MarketingQuestion[];
  statement: ReactNode;
  /** The search result's and the browser tab's title, whole. */
  title: string;
};

const NUMBERS = ["01", "02", "03", "04"] as const;

/** A headline's sentence that starts its own line on a laptop. */
export const line = (chunks: ReactNode) => <span className="st-line">{chunks}</span>;

/** A statement's ink sentences; the rest of it is faint. */
export const ink = (chunks: ReactNode) => <b>{chunks}</b>;

export async function getSolutionMetadata({
  content,
  slug,
}: {
  content: SolutionContent;
  slug: SolutionSlug;
}): Promise<Metadata> {
  const [language, names] = await Promise.all([lang(), getSolutionNames()]);
  const href = getSolutionHref(slug);

  return {
    alternates: getLocalizedAlternates({ href, language }),
    description: content.description,
    openGraph: getPageShareCardImage({ alt: names[slug].name, href, locale: language }),
    title: { absolute: content.title },
  };
}

async function IdeaChapter({
  flip,
  idea,
  number,
}: {
  flip: boolean;
  idea: SolutionIdea;
  number: string;
}) {
  const features = await getFeatureNames();

  return (
    <Chapter flip={flip} scene={idea.scene}>
      <SectionNumber name={idea.label} number={number} />
      <h2 className="st-h2 st-trim">{idea.headline}</h2>
      <p className="st-lead st-trim">{idea.lead}</p>
      <Link className="st-more st-idea-more" href={getFeatureHref(idea.feature)}>
        {features[idea.feature].name}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </Chapter>
  );
}

async function AlsoInYourPlan({ also }: { also: SolutionContent["also"] }) {
  const [t, features] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <section aria-labelledby="also-title" className="st-sec st-wrap">
      <h2 className="st-h2 st-trim" id="also-title">
        {t({
          description:
            "Heading over a solution page's last features: more of what a study plan includes.",
          message: "Also in your plan",
        })}
      </h2>
      <div className="st-cells st-also">
        {also.cells.map((cell) => (
          <Cell
            href={getFeatureHref(cell.feature)}
            key={cell.feature}
            name={features[cell.feature].name}
            span={also.span}
            what={cell.what}
          >
            <Plate alt={cell.alt} center={cell.center} name={cell.plate} />
          </Cell>
        ))}
      </div>
    </section>
  );
}

/**
 * A solution page: its promise over the goal box holding the solution's sentence, four example
 * goals hanging from it, the pain in one statement, four ideas in the order the visitor worries
 * about them (each beside a real scene), more of the plan, three questions and the band.
 */
export async function SolutionPage({
  content,
  slug,
}: {
  content: SolutionContent;
  slug: SolutionSlug;
}) {
  const [t, locale, names] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getSolutionNames(),
  ]);

  const name = names[slug].name;
  const example = content.examples[0];
  const space = getSentenceSpace(locale);

  const jsonLd = [
    breadcrumbJsonLd([
      { name: t("Solutions"), url: getLocalizedUrl({ href: "/solutions", language: locale }) },
      { name, url: getLocalizedUrl({ href: getSolutionHref(slug), language: locale }) },
    ]),
    faqJsonLd(content.questions),
  ];

  return (
    <PublicPage
      closing={<SiteClosing example={example} mood={content.mood} />}
      ownStart
      pathname={getSolutionHref(slug)}
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <JsonLd items={jsonLd} />
      <PublicViewTracker contentId={slug} page="solution" />

      <IndexHero example={example} name={name} title={content.promise}>
        <GoalTree
          examples={content.examples.map((words) => ({ id: words, words }))}
          formId="goal"
          label={t("Examples")}
          note={t("Start free, no account needed.")}
          noteId={INDEX_NOTE_ID}
          placeholder={example}
        />
      </IndexHero>

      <Statement>{content.statement}</Statement>

      {content.ideas.map((idea, index) => (
        <IdeaChapter
          flip={index % 2 === 1}
          idea={idea}
          key={idea.feature}
          number={NUMBERS[index] ?? ""}
        />
      ))}

      <AlsoInYourPlan also={content.also} />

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
    </PublicPage>
  );
}
