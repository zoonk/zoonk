import { JsonLd } from "@/components/public/json-ld";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getAppLocale } from "@/i18n/locale";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { FEATURE_SLUGS, type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { type PlateName } from "@/lib/public/plate-stills";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Cell, type CellSpan, Group } from "./feature-cells";
import { FeatureTree } from "./feature-tree";
import { IndexHero, em } from "./index-hero";
import { getMenuGroups } from "./marketing-menu-data";
import { getFeatureNames, getMarketingIndexTitles, getToolNames } from "./marketing-names";
import { MapPicture, Plate, SplitPlate, ToolDoor } from "./site-pieces";
import "@/components/public/public-site.css";
import "@/components/public/public-site-solutions.css";

export async function getFeaturesIndexMetadata(): Promise<Metadata> {
  const language = await lang();

  const [t, titles] = await Promise.all([
    getExtracted("marketing"),
    getMarketingIndexTitles(language),
  ]);

  return {
    alternates: getLocalizedAlternates({ href: "/features", language }),
    description: t(
      "Explore short lessons with hands-on practice, personal tutoring, mock exams and conversation practice in a Zoonk study plan.",
    ),
    openGraph: getPageShareCardImage({ alt: titles.features, href: "/features", locale: language }),
    title: { absolute: t("Features: everything your study plan does for you | Zoonk") },
  };
}

type Names = Awaited<ReturnType<typeof getFeatureNames>>;

/** A cell that shows one real screen. */
function ScreenCell({
  alt,
  names,
  plate,
  slug,
  span,
}: {
  alt: string;
  names: Names;
  plate: PlateName;
  slug: FeatureSlug;
  span: CellSpan;
}) {
  return (
    <Cell href={getFeatureHref(slug)} name={names[slug].name} span={span} what={names[slug].line}>
      <Plate alt={alt} name={plate} />
    </Cell>
  );
}

async function ToolsGroup({ word }: { word: string }) {
  const [t, tools] = await Promise.all([getExtracted("marketing"), getToolNames()]);

  return (
    <Group id="tools" line={t("Try one thing right now. No account needed.")} word={word}>
      <Cell
        href={getFeatureHref("mind-maps")}
        name={tools["mind-maps"].name}
        span="third"
        what={tools["mind-maps"].line}
      >
        <div className="st-plate st-plate-tool">
          <ToolDoor
            action={t("Make my map")}
            framed={false}
            href={getFeatureHref("mind-maps")}
            lead={t("A mind map of")}
            words={t("percent change")}
          />
          <MapPicture alt={t("A mind map of percent change, drawn on one page.")} id="percent" />
        </div>
      </Cell>
      <Cell
        href={getFeatureHref("short-lessons")}
        name={tools["short-lessons"].name}
        span="third"
        what={tools["short-lessons"].line}
      >
        <Plate
          alt={t("A question explained step by step, as a short lesson.")}
          name="featuresWorked"
        />
      </Cell>
      <Cell
        href={getFeatureHref("study-plan")}
        name={tools["study-plan"].name}
        span="third"
        what={tools["study-plan"].line}
      >
        <Plate
          alt={t("The first lessons of a plan to become a data analyst.")}
          name="featuresPlanMaker"
        />
      </Cell>
    </Group>
  );
}

async function PlanGroup({ names, word }: { names: Names; word: string }) {
  const t = await getExtracted("marketing");
  const common = { names, span: "quarter" } as const;

  return (
    <Group id="plan" line={t("Know what to study today.")} word={word}>
      <ScreenCell
        {...common}
        alt={t("Today’s lessons in an exam prep plan.")}
        plate="featuresPlan"
        slug="study-plan"
      />
      <ScreenCell
        {...common}
        alt={t("A level result, and the lessons it lets you skip.")}
        plate="featuresLevel"
        slug="skip-what-you-know"
      />
      <ScreenCell
        {...common}
        alt={t("What we understood from a file you attached.")}
        plate="featuresUnderstood"
        slug="your-own-material"
      />
      <ScreenCell
        {...common}
        alt={t("An email reminder set for the time you picked.")}
        plate="featuresReminders"
        slug="study-reminders"
      />
    </Group>
  );
}

async function LearnGroup({ names, word }: { names: Names; word: string }) {
  const t = await getExtracted("marketing");
  const common = { names, span: "third" } as const;

  return (
    <Group id="learn" line={t("Lessons you’ll actually finish.")} word={word}>
      <div className="st-split-row">
        <Cell
          href={getFeatureHref("short-lessons")}
          name={names["short-lessons"].name}
          span="half"
          what={names["short-lessons"].line}
        >
          <SplitPlate
            first={{
              alt: t("A slider changes the discount and shows the bike’s new price."),
              name: "featuresLessonTry",
            }}
            second={{
              alt: t("A finished lesson, with the Brain Power it earned."),
              name: "featuresLessonDone",
            }}
          />
        </Cell>
        <Cell
          href={getFeatureHref("mind-maps")}
          name={names["mind-maps"].name}
          span="half"
          what={names["mind-maps"].line}
        >
          <div className="st-plate st-plate-map">
            <MapPicture
              alt={t("A mind map of how small an atom is, a whole lesson on one page.")}
              id="atom"
            />
          </div>
        </Cell>
      </div>
      <ScreenCell
        {...common}
        alt={t("The personal tutor answering a question about the exercise on screen.")}
        plate="featuresTutor"
        slug="personal-tutor"
      />
      <ScreenCell
        {...common}
        alt={t("The mistakes notebook, with the questions you fixed.")}
        plate="featuresNotebook"
        slug="mistake-review"
      />
      <ScreenCell
        {...common}
        alt={t("A review question from an earlier lesson.")}
        plate="featuresReview"
        slug="spaced-review"
      />
    </Group>
  );
}

async function PracticeGroup({ names, word }: { names: Names; word: string }) {
  const t = await getExtracted("marketing");
  const common = { names, span: "quarter" } as const;

  return (
    <Group id="practice" line={t("See if you’re ready before it counts.")} word={word}>
      <ScreenCell
        {...common}
        alt={t("Brazil selected on a map of the Americas.")}
        plate="featuresPractice"
        slug="hands-on-practice"
      />
      <ScreenCell
        {...common}
        alt={t("A mock exam result with the overall score and a breakdown by subject.")}
        plate="featuresMock"
        slug="mock-exams"
      />
      <ScreenCell
        {...common}
        alt={t("A practice call about to start, with who you’ll talk to and why.")}
        plate="featuresCall"
        slug="conversation-practice"
      />
      <ScreenCell
        {...common}
        alt={t("A passage from an essay and a suggestion for how to back up the argument.")}
        plate="featuresWriting"
        slug="writing-feedback"
      />
      <div className="st-split-row">
        <Cell
          href={getFeatureHref("challenges")}
          name={names.challenges.name}
          span="half"
          what={names.challenges.line}
        >
          <SplitPlate
            first={{ alt: t("A challenge question against the Trickster."), name: "featuresDuel" }}
            second={{ alt: t("The challenge won."), name: "featuresDuelWon" }}
          />
        </Cell>
        <ScreenCell
          alt={t("A certificate of completion with the learner’s name.")}
          names={names}
          plate="featuresCertificate"
          slug="certificates"
          span="half"
        />
      </div>
    </Group>
  );
}

/**
 * Features: the tree under the box is the whole table of contents, then each group gets its big
 * word, one line, and every feature with a real screen of it.
 */
export async function FeaturesIndexPage() {
  const locale = await getAppLocale();

  const [t, names, groups, goals] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getMenuGroups(),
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

  const word = (id: string) => groups.find((group) => group.id === id)?.title ?? "";

  return (
    <PublicPage
      closing={<SiteClosing example={goals["career-change"]} mood="cheer" />}
      ownStart
      pathname="/features"
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="feature" />

      <IndexHero
        example={goals["exam-prep"]}
        name={t("Features")}
        title={t.rich({
          description:
            "The Features page's short headline, also used in the menu. Keep it under 45 characters where possible and put the emphasis on finishing. <em> marks the highlighted phrase.",
          message: "Everything it takes to <em>finish</em> what you start.",
          values: { em },
        })}
      >
        <FeatureTree groups={groups} />
      </IndexHero>

      <ToolsGroup word={word("tools")} />
      <PlanGroup names={names} word={word("plan")} />
      <LearnGroup names={names} word={word("learn")} />
      <PracticeGroup names={names} word={word("practice")} />
    </PublicPage>
  );
}
