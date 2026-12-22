import { HeroMap, MapMakerHero } from "@/components/tools/tool-heroes";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { getFeatureNames } from "../marketing-names";
import { Cast, Piece, Prop } from "../poster-art";

export async function getMindMapsPage(): Promise<FeaturePageContent> {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return {
    closing: t({
      description: "The closing goal box's example on the Mind map maker page, after “I want to”.",
      message: "understand quantum physics",
    }),
    closingTitle: t.rich({
      description:
        "The Mind map maker page's last line, over the goal box: turn the topic into a study plan. <em> marks the part on its own line.",
      message: "Now make it <em>a study plan.</em>",
      values: { em },
    }),
    description: t(
      "A mind map maker: type a topic or add your notes, a PDF or a photo of a page, and get a drawn mind map to download or share. No account needed.",
    ),
    hero: (
      <CenterHero
        behind={
          <Scene height={620} phone={0} width={1440}>
            <Prop eager at={[60, 340, 200, -10]} name="music" phone={null} />
            <Prop eager at={[1170, 340, 210, 14]} name="biology" phone={null} />
          </Scene>
        }
        scene={
          <Scene height={840} phone={450} width={1440}>
            <HeroMap
              at={[320, 50, 800, -2]}
              id="atom"
              layer={3}
              phone={[15, 24, 360, -2]}
              priority
            />
            <Prop
              eager
              at={[110, 160, 290, -14]}
              layer={4}
              name="drawing"
              phone={[-18, 366, 96, -14]}
            />
            <Cast
              eager
              at={[1050, 250, 330, 9]}
              layer={4}
              name="zu-wow"
              phone={[266, 350, 124, 8]}
            />
          </Scene>
        }
        title={t.rich({
          description: "The Mind map maker page's headline. <em> marks the part on its own line.",
          message: "Make a mind map <em>of any topic.</em>",
          values: { em },
        })}
        tone="peach"
      >
        <MapMakerHero />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Mind map maker page: a map can be made from the visitor's notes. <em> marks the part on its own line.",
          message: "Start from <em>your own notes.</em>",
          values: { em },
        }),
        id: "notes",
        lead: t(
          "Attach class notes or a photo of the board, and we draw a map that’s yours alone.",
        ),
        link: { name: names["your-own-material"].name, slug: "your-own-material" },
        scene: (
          <Scene height={760} phone={440}>
            <HeroMap at={[140, 90, 500, 5]} id="percent" phone={[85, 30, 290, 5]} />
            <Prop
              at={[-80, 360, 340, -10]}
              layer={4}
              name="creative-writing"
              phone={[-10, 210, 190, -10]}
            />
          </Scene>
        ),
        tone: "sky",
      },
      {
        headline: t.rich({
          description:
            "On the Mind map maker page: in a study plan, each lesson comes with a mind map. <em> marks the part on its own line.",
          message: "Every lesson <em>has one.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("Start a study plan and every lesson comes with its own map."),
        link: { name: names["study-plan"].name, slug: "study-plan" },
        scene: (
          <Scene height={760} phone={500}>
            <Piece
              alt={t("The Mind maps page of a study plan, with a map for each lesson.")}
              at={[80, 90, 440, -3]}
              name="mapLibrary"
              phone={[30, 30, 330, -2]}
            />
            <Cast at={[370, 390, 280, 8]} layer={4} name="zu-cheer" phone={[215, 290, 170, 8]} />
          </Scene>
        ),
        tone: "violet",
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
    related: ["short-lessons", "study-plan", "personal-tutor", "spaced-review"],
    statement: t.rich({
      description:
        "The Mind map maker page's problem, then what a map gives. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>Notes run for pages.</back> The night before a test, you need it all in one look.",
      values: { back },
    }),
    title: t("Mind map maker, from any topic or your notes | Zoonk"),
  };
}
