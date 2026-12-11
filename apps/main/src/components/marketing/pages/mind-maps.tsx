import { HeroMap, MapMakerHero, getExampleMapTitles } from "@/components/tools/tool-heroes";
import { type ExampleMindMapId } from "@/lib/public/examples/mind-maps/example-mind-maps";
import { getFeatureHref } from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";
import { ExampleTabs } from "../example-tabs";
import { Cell } from "../feature-cells";
import { type FeaturePageContent } from "../feature-page";
import { type MarginNote, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { getFeatureNames, getToolNames } from "../marketing-names";
import { MapPicture, Plate, Said, Scene, Stem } from "../site-pieces";

const MAP_NOTES = ["numbered", "drawing", "compare", "summary"] as const;

type MapNote = (typeof MAP_NOTES)[number];

/** Where each note points on the two English maps, in the maps' own 1024 units. */
const SPOTS: Record<ExampleMindMapId, Record<MapNote, { x: number; y: number }>> = {
  atom: {
    compare: { x: 866, y: 790 },
    drawing: { x: 975, y: 360 },
    numbered: { x: 26, y: 110 },
    summary: { x: 38, y: 953 },
  },
  percent: {
    compare: { x: 988, y: 800 },
    drawing: { x: 918, y: 320 },
    numbered: { x: 28, y: 70 },
    summary: { x: 38, y: 945 },
  },
};

const MAP_UNITS = 1024;

const SIDES: Record<MapNote, MarginNote["side"]> = {
  compare: "right",
  drawing: "right",
  numbered: "left",
  summary: "left",
};

/** The four notes on a map, each joined to its spot. */
async function getMapNotes(id: ExampleMindMapId): Promise<MarginNote[]> {
  const t = await getExtracted("marketing");

  const texts: Record<MapNote, string> = {
    compare: t("Side by side when two things compare"),
    drawing: t("A drawing where words fall short"),
    numbered: t("Numbered in the order to read it"),
    summary: t("The whole idea in one line"),
  };

  return MAP_NOTES.map((note) => ({
    at: SPOTS[id][note].y / MAP_UNITS,
    side: SIDES[note],
    text: texts[note],
    x: SPOTS[id][note].x / MAP_UNITS,
  }));
}

/** The hero: the two real maps as tabs, each with its notes. */
async function MapsHero() {
  const [t, titles, atomNotes, percentNotes] = await Promise.all([
    getExtracted("marketing"),
    getExampleMapTitles(),
    getMapNotes("atom"),
    getMapNotes("percent"),
  ]);

  return (
    <ExampleTabs
      label={t("Example maps")}
      tabs={[
        { id: "atom", name: titles.atom },
        { id: "percent", name: titles.percent },
      ]}
    >
      {[
        <Stage key="atom" notes={atomNotes}>
          <HeroMap id="atom" priority />
        </Stage>,
        <Stage key="percent" notes={percentNotes}>
          <HeroMap id="percent" />
        </Stage>,
      ]}
    </ExampleTabs>
  );
}

export async function getMindMapsPage(): Promise<FeaturePageContent> {
  const [t, names, tools] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getToolNames(),
  ]);

  return {
    alsoCells: (
      <>
        <Cell
          href={getFeatureHref("short-lessons")}
          name={names["short-lessons"].name}
          span="third"
          what={names["short-lessons"].line}
        >
          <Plate
            alt={t("A lesson screen with a bar chart of sales by month.")}
            name="mapsAlsoChart"
          />
        </Cell>
        <Cell
          href={getFeatureHref("study-plan")}
          name={tools["study-plan"].name}
          span="third"
          what={tools["study-plan"].line}
        >
          <Plate
            alt={t("Today's lessons in a plan made from a biology chapter.")}
            name="mapsAlsoPlan"
          />
        </Cell>
        <Cell
          href={getFeatureHref("spaced-review")}
          name={names["spaced-review"].name}
          span="third"
          what={names["spaced-review"].line}
        >
          <Plate alt={t("A review question from an earlier lesson.")} name="mapsAlsoReview" />
        </Cell>
      </>
    ),
    closing: t({
      description: "The closing goal box's example on the Mind map maker page, after “I want to”.",
      message: "understand quantum physics",
    }),
    description: t(
      "A mind map maker: type a topic or add your notes, a PDF or a photo of a page, and get a drawn mind map to download or share. No account needed.",
    ),
    headline: t.rich({
      description:
        "The Mind map maker page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "Make a mind map of <em>any topic.</em>",
      values: { em },
    }),
    hero: <MapsHero />,
    ideas: [
      {
        headline: t("Start from your own notes."),
        lead: t(
          "Attach class notes or a photo of the board, and we draw a map that's yours alone.",
        ),
        link: { name: names["your-own-material"].name, slug: "your-own-material" },
        scene: (
          <Scene>
            <Said
              lead={t("A mind map of")}
              words={t({
                description:
                  "What a learner gave the mind map maker in an example: their own notes from class.",
                message: "my math notes",
              })}
            />
            <Stem center />
            <MapPicture
              alt={t("A mind map of percent change, drawn from a learner's math notes.")}
              id="percent"
            />
          </Scene>
        ),
      },
      {
        headline: t("In a plan, every lesson has one."),
        lead: t("Start a study plan and every lesson and chapter comes with its own map."),
        link: { name: names["study-plan"].name, slug: "study-plan" },
        scene: (
          <Scene>
            <Plate
              alt={t("The Mind maps page of a study plan, with a map for each lesson.")}
              name="mapsLibrary"
            />
          </Scene>
        ),
      },
    ],
    mood: "wow",
    questions: [
      {
        answer: t("No. Type a topic or add your notes, and we make your map."),
        id: "account",
        question: t("Do I need an account?"),
      },
      {
        answer: t(
          "Yes. Add a PDF, a photo of a page or your own text, and the map is made from what it says.",
        ),
        id: "notes",
        question: t("Can I make a map from my notes?"),
      },
      {
        answer: t(
          "Yes. A map made from your file is yours alone, and no one else sees it unless you share its link. You can stop sharing at any time.",
        ),
        id: "private",
        question: t("Are my files private?"),
      },
    ],
    statement: t.rich({
      description:
        "The Mind map maker page's statement: the pain, then what a map does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Notes run for pages.</b> The night before a test, you need the whole topic in one look. <b>A map gives you that.</b>",
      values: { b },
    }),
    title: t("Mind map maker, from any topic or your notes | Zoonk"),
    tool: <MapMakerHero />,
  };
}
