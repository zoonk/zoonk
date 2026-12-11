import { GoalForm } from "@/components/public/goal-form";
import { JsonLd } from "@/components/public/json-ld";
import { DISCLOSURE_LINK_CLASS, PublicDisclosure } from "@/components/public/public-disclosure";
import { PublicPage } from "@/components/public/public-page";
import { PublicQuestions } from "@/components/public/public-questions";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getAppLocale } from "@/i18n/locale";
import { Link, getPathname } from "@/i18n/navigation";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type FeatureSlug, getFeatureHref, isToolPage } from "@/lib/public/marketing-pages";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/public/structured-data";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { getFeatureNames, getToolNames } from "./marketing-names";
import { type MarketingQuestion } from "./pages/shared-questions";
import { FeatureRows, SectionNumber, Statement } from "./site-pieces";

/** The goal box's form on a feature page, which its example tabs fill. */
export const FEATURE_FORM_ID = "goal";
const FEATURE_NOTE_ID = "goal-note";

/** One numbered idea: its text on five columns beside one scene on five, sides alternating. */
type FeatureIdea = {
  headline: string;
  /** The idea's word beside its number, such as "Another way"; a tool page's ideas have none. */
  label?: string;
  lead: string;
  link?: { name: string; slug: FeatureSlug };
  scene: ReactNode;
};

export type FeaturePageContent = {
  /** A tool page's "See also": three cells, each with a real screen. Without it, three link rows. */
  alsoCells?: ReactNode;
  /** The closing box's example, after "I want to". */
  closing: string;
  description: string;
  /** The goal box's example in the hero; a tool page draws its own box instead (`tool`). */
  example?: string;
  /** The H1, with its one highlighted phrase in `<em>`. */
  headline: ReactNode;
  /** The feature at work under the box: example tabs over the stage, or the stage alone. */
  hero: ReactNode;
  ideas: readonly FeatureIdea[];
  /** Zu's mood on the closing band. */
  mood: BuddyExpression;
  questions: readonly MarketingQuestion[];
  /** "See also" as link rows, when the page has no cells. */
  related?: readonly FeatureSlug[];
  /** The pain, then "we do that": the ink sentences in `<b>`. */
  statement: ReactNode;
  /** The search result's and the browser tab's title, whole. */
  title: string;
  /** A tool page's own box and its note on the stem, in the goal box's place. */
  tool?: ReactNode;
};

/** The goal box with its note on the stem under it. */
async function HeroGoal({ example }: { example: string }) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return (
    <>
      <GoalForm
        action={getPathname({ href: "/start", locale })}
        example={example}
        id={FEATURE_FORM_ID}
        noteId={FEATURE_NOTE_ID}
      />
      <div className="st-onstem">
        <p className="st-note" id={FEATURE_NOTE_ID}>
          {t("Start free, no account needed.")}
        </p>
      </div>
    </>
  );
}

function IdeaSection({ flip, idea, number }: { flip: boolean; idea: FeatureIdea; number: string }) {
  return (
    <section className="st-sec st-chapter st-idea st-wrap st-grid" data-flip={flip || undefined}>
      <div className="st-txt">
        {idea.label && <SectionNumber name={idea.label} number={number} />}
        <h2 className="st-h2 st-trim">{idea.headline}</h2>
        <p className="st-lead st-trim">{idea.lead}</p>
        {idea.link && (
          <Link className="st-more" href={getFeatureHref(idea.link.slug)}>
            {idea.link.name}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        )}
      </div>
      {idea.scene}
    </section>
  );
}

async function SeeAlsoRows({ slugs }: { slugs: readonly FeatureSlug[] }) {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <section aria-labelledby="see-also" className="st-sec st-also st-wrap st-grid" data-rows>
      <h2 className="st-h2 st-trim" id="see-also">
        {t("See also")}
      </h2>
      <FeatureRows
        rows={slugs.map((slug) => ({ line: names[slug].line, name: names[slug].name, slug }))}
      />
    </section>
  );
}

async function SeeAlsoCells({ children }: { children: ReactNode }) {
  const t = await getExtracted("marketing");

  return (
    <section aria-labelledby="see-also" className="st-sec st-also st-wrap">
      <h2 className="st-h2 st-trim" id="see-also">
        {t("See also")}
      </h2>
      <div className="st-cells">{children}</div>
    </section>
  );
}

/**
 * A feature page, and a tool page (whose own box takes the goal box's place): its name, its promise,
 * the box, the feature at work under it, the pain in one statement, the ideas, "See also", three
 * questions and the closing band.
 */
export async function FeaturePage({
  content,
  slug,
}: {
  content: FeaturePageContent;
  slug: FeatureSlug;
}) {
  const [t, locale, names, tools] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getFeatureNames(),
    getToolNames(),
  ]);

  const name = isToolPage(slug) ? tools[slug].name : names[slug].name;
  const pathname = getFeatureHref(slug);
  const space = getSentenceSpace(locale);

  const jsonLd = [
    breadcrumbJsonLd([
      { name: t("Features"), url: getLocalizedUrl({ href: "/features", language: locale }) },
      { name, url: getLocalizedUrl({ href: pathname, language: locale }) },
    ]),
    faqJsonLd(content.questions),
  ];

  return (
    <PublicPage
      closing={<SiteClosing example={content.closing} mood={content.mood} />}
      ownStart
      pathname={pathname}
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <JsonLd items={jsonLd} />
      <PublicViewTracker contentId={slug} page="feature" />

      <section className="st-hero st-wrap" data-page="feature">
        <p className="st-eyebrow st-trim">{name}</p>
        <h1 className="st-display st-trim">{content.headline}</h1>
        {content.tool ?? (content.example && <HeroGoal example={content.example} />)}
        {content.hero}
      </section>

      <Statement>{content.statement}</Statement>

      {content.ideas.map((idea, index) => (
        <IdeaSection
          flip={index % 2 === 1}
          idea={idea}
          key={idea.headline}
          number={String(index + 1).padStart(2, "0")}
        />
      ))}

      {content.alsoCells ? (
        <SeeAlsoCells>{content.alsoCells}</SeeAlsoCells>
      ) : (
        content.related && <SeeAlsoRows slugs={content.related} />
      )}

      <PublicQuestions id="questions-title">
        {content.questions.map((item, index) => (
          <PublicDisclosure key={item.id} open={index === 0} summary={item.question}>
            <p>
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
