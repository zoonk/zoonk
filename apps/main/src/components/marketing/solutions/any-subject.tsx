import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFeatureHref } from "@/lib/public/marketing-pages";
import { Say, Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { getExtracted } from "next-intl/server";
import { HeroGoal } from "../hero-goal";
import { getDrawingIdea } from "../pages/hands-on-ideas";
import { getAiLessonsQuestion } from "../pages/shared-questions";
import { Cast, Piece, Prop } from "../poster-art";
import { type SolutionContent } from "../solution-page";
import { ToolBoxLink } from "../tool-box-link";

/** The three questions a visitor asks first, the first one open. */
async function getAnySubjectQuestions(): Promise<SolutionContent["questions"]> {
  const [t, aiQuestion] = await Promise.all([getExtracted("marketing"), getAiLessonsQuestion()]);

  return [
    {
      answer: t(
        "Try music, physics, history, public speaking or a subject of your own. You can play a chord in one lesson and run an experiment in another.",
      ),
      id: "what",
      question: t("What can I learn?"),
    },
    {
      answer: t(
        "As much as you like. Each lesson takes a few minutes, and one is enough for a day.",
      ),
      id: "time",
      question: t("How much time does it take?"),
    },
    aiQuestion,
  ];
}

const INNER_ORBIT: CSSPropertiesWithVariables = {
  "--orbit-phone-shape": "0.62",
  "--orbit-phone-w": "430",
  "--orbit-phone-y": "-230",
  "--orbit-shape": "1.75",
  "--orbit-w": "1240",
  "--orbit-y": "-126",
};

const OUTER_ORBIT: CSSPropertiesWithVariables = {
  "--orbit-phone-shape": "0.7",
  "--orbit-phone-w": "640",
  "--orbit-phone-y": "-230",
  "--orbit-shape": "1.75",
  "--orbit-w": "1640",
  "--orbit-y": "-126",
};

/** Subjects that have nothing in common circle the question, the way an atom's electrons do. */
function Orbits() {
  return (
    <Scene height={345} phone={290} width={1440}>
      <div className="st-orbit" style={INNER_ORBIT} />
      <div className="st-orbit" style={OUTER_ORBIT} />
      <Prop at={[52, -456, 210, -8]} name="photography" phone={[-24, 22, 116, -8]} />
      <Prop at={[-70, -126, 250, -6]} name="quantum-physics" phone={null} />
      <Prop at={[150, 84, 200, 8]} name="pour-over-coffee" phone={[14, 134, 112, 8]} />
      <Prop at={[1172, -486, 200, 8]} name="music" phone={[292, 16, 104, 8]} />
      <Prop at={[1270, -176, 230, 6]} name="psychology" phone={null} />
      <Prop at={[1080, 64, 230, -8]} name="american-sign-language" phone={[266, 126, 120, -8]} />
      <Cast at={[570, 29, 300, 0]} name="zu-wow" phone={[105, 60, 180, 0]} />
    </Scene>
  );
}

async function AnySubjectHero() {
  const [t, goals, more] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans("learn-anything"),
  ]);

  const goal = goals["learn-anything"];

  return (
    <CenterHero
      clip
      scene={<Orbits />}
      size="hero"
      title={t.rich({
        description: "The Any subject page's headline. <em> marks the part on its own line.",
        message: "Learn what you’re <em>curious about.</em>",
        values: { em },
      })}
      tone="violet"
    >
      <HeroGoal
        choices={[
          goal,
          more[0].goal,
          more[1].goal,
          t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
            message: "learn to draw portraits",
          }),
        ]}
        example={goal}
      />
    </CenterHero>
  );
}

/** Where do I start, will I finish it, can I go further, and will it stay fun. */
export async function getAnySubjectSolution(): Promise<SolutionContent> {
  const [t, goals, questions, handsOn] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAnySubjectQuestions(),
    getDrawingIdea(),
  ]);

  return {
    also: ["mind-maps", "certificates", "skip-what-you-know", "study-reminders"],
    closing: t.rich({
      description:
        "The Any subject page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "What do you <em>wonder about?</em>",
      values: { em },
    }),
    description: t(
      "Tell Zoonk what you’re curious about. You get a course from scratch in lessons of a few minutes, with mind maps and challenges along the way. Start free.",
    ),
    example: goals["learn-anything"],
    hero: <AnySubjectHero />,
    ideas: [
      {
        action: (
          <ToolBoxLink
            action={t({ description: "The Ask a question box's button.", message: "Explain it" })}
            href={getFeatureHref("short-lessons")}
            lead={t({
              description:
                "The Ask a question box starts with this word; the visitor types what to explain after it, as in “Explain how inflation works”.",
              message: "Explain",
            })}
            words={t({
              description:
                "An example in the Ask a question box, after “Explain”: something a curious visitor asks.",
              message: "whether light is a wave or a particle",
            })}
          />
        ),
        feature: "short-lessons",
        headline: t.rich({
          description:
            "On the Any subject page, over the box that explains one question. <em> marks the part on its own line.",
          message: "Start with <em>one question.</em>",
          values: { em },
        }),
        lead: t("Ask one question and get it explained as a short lesson, no account needed."),
        scene: (
          <Scene height={760} phone={500}>
            <Piece
              alt={t("A short lesson’s question: is light a wave or a particle?")}
              at={[165, 140, 450, 3]}
              name="lessonLight"
              phone={[35, 40, 325, 2]}
            />
            <Cast at={[-5, 390, 235, -6]} layer={4} name="zu-think" phone={[-10, 290, 150, -6]} />
          </Scene>
        ),
        tone: "sky",
      },
      {
        feature: "study-plan",
        headline: t.rich({
          description:
            "On the Any subject page, over today's lessons in a plan. <em> marks the part on its own line.",
          message: "Then a whole course, <em>bit by bit.</em>",
          values: { em },
        }),
        lead: t("Tell us what you want to understand, and your plan starts from scratch."),
        scene: (
          <Scene height={820} phone={560}>
            <Piece
              alt={t(
                "Today’s lessons in a plan about quantum physics, the next one ready to start.",
              )}
              at={[0, 110, 440, -3]}
              name="planPhysics"
              phone={[30, 30, 320, -2]}
            />
            <Cast at={[385, 440, 250, 6]} layer={4} name="zu-happy" phone={[248, 392, 138, 6]} />
          </Scene>
        ),
        tone: "blue",
      },
      {
        feature: "personal-tutor",
        headline: t.rich({
          description:
            "On the Any subject page, over a chat with the personal tutor. <em> marks the part on its own line.",
          message: "Ask whatever <em>comes next.</em>",
          values: { em },
        }),
        lead: t("Didn’t click? Ask for another example, a simpler explanation or the next step."),
        scene: (
          <Scene height={800} phone={560}>
            <Cast at={[190, 20, 370, 6]} name="zu-kind" phone={[170, -10, 205, 6]} />
            <Piece
              alt={t("The personal tutor giving another example of light acting like a wave.")}
              at={[60, 310, 460, -2]}
              layer={3}
              name="tutorLight"
              phone={[25, 160, 340, -2]}
            />
          </Scene>
        ),
        tone: "mint",
      },
      {
        feature: "challenges",
        headline: t.rich({
          description:
            "On the Any subject page, over a challenge against a rival. <em> marks the part on its own line.",
          message: "A rival to beat <em>along the way.</em>",
          values: { em },
        }),
        lead: t("Every ten lessons or so, a rival challenges you on what you’ve learned."),
        scene: (
          <Scene height={820} phone={560}>
            <Piece
              alt={t("A challenge question against the Trickster.")}
              at={[10, 110, 420, -3]}
              name="duel"
              phone={[14, 30, 310, -3]}
            />
            <Cast
              at={[250, 370, 370, 4]}
              layer={4}
              name="trickster-sly"
              phone={[180, 270, 210, 4]}
            />
          </Scene>
        ),
        tone: "violet",
      },
      { ...handsOn, feature: "hands-on-practice", tone: "peach" },
    ],
    mood: "wow",
    problem: (
      <Say>
        {t.rich({
          description:
            "The Any subject page's problem, then what Zoonk does about it. <back> marks the first part, drawn lighter.",
          message: "<back>A thick book is hard to start.</back> Short lessons get you going.",
          values: { back },
        })}
      </Say>
    ),
    questions,
    title: t("Learn anything: a course from scratch, a few minutes at a time | Zoonk"),
  };
}
