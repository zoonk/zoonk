import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Say, Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { CostSection } from "../cost-section";
import { HeroGoal } from "../hero-goal";
import { getWavesIdea } from "../pages/hands-on-ideas";
import { getFreeQuestion } from "../pages/shared-questions";
import { Cast, Piece, Prop } from "../poster-art";
import { type SolutionContent } from "../solution-page";

/** A desk seen from above: the class's notes, a question about them and the things around them. */
async function SchoolHero() {
  const [t, goals, more] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans("school-and-college"),
  ]);

  const goal = goals["school-and-college"];

  return (
    <SplitHero
      flip
      lead={t("Attach your notes, slides or syllabus, and the plan follows your class.")}
      scene={
        <Scene height={860} phone={640}>
          <Prop eager at={[-110, 30, 250, -12]} name="mathematics" phone={[-20, 6, 130, -12]} />
          <Prop eager at={[370, 20, 260, 12]} name="creative-writing" phone={[268, 24, 130, 12]} />
          <Piece
            eager
            alt={t("What we understood from a student’s linear algebra lecture notes.")}
            at={[60, 90, 400, -4]}
            cut={352}
            layer={3}
            name="understoodSchool"
            phone={[40, 60, 300, -3]}
          />
          <Prop
            eager
            at={[-150, 500, 250, 8]}
            layer={4}
            name="history"
            phone={[-20, 420, 120, 8]}
          />
          <Piece
            eager
            alt={t("The personal tutor explaining why swapping two rows of a matrix is allowed.")}
            at={[180, 462, 380, 4]}
            layer={5}
            name="tutorSchool"
            phone={[95, 340, 285, 3]}
          />
        </Scene>
      }
      title={t.rich({
        description: "The School and college page's headline. <em> marks the part on its own line.",
        message: "A plan that follows <em>your class.</em>",
        values: { em },
      })}
      tone="sky"
    >
      <HeroGoal
        choices={[
          goal,
          more[0].goal,
          more[1].goal,
          t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
            message: "keep up with my calculus class",
          }),
        ]}
        example={goal}
      />
    </SplitHero>
  );
}

/** Will it follow my class, will it fit around it, will I be ready for the test, and my essays. */
export async function getSchoolAndCollegeSolution(): Promise<SolutionContent> {
  const [t, goals, freeQuestion, handsOn] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
    getWavesIdea(),
  ]);

  return {
    also: ["personal-tutor", "spaced-review", "mind-maps", "mistake-review"],
    closing: t.rich({
      description:
        "The School and college page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "What are you <em>studying now?</em>",
      values: { em },
    }),
    cost: (side) => <CostSection {...side} />,
    description: t(
      "Upload your class slides, notes or syllabus, and Zoonk builds a study plan from them: short lessons on what your exam covers, a few at a time. Start free.",
    ),
    example: goals["school-and-college"],
    hero: <SchoolHero />,
    ideas: [
      {
        feature: "your-own-material",
        headline: t.rich({
          description:
            "On the School and college page, over a plan made from the student's own file. <em> marks the part on its own line.",
          message: "Start from <em>your own notes.</em>",
          values: { em },
        }),
        lead: t("Attach your slides, notes or syllabus, and your lessons follow your class."),
        scene: (
          <Scene height={820} phone={560}>
            <Piece
              alt={t("What we understood from a student’s biology chapter.")}
              at={[170, 100, 430, 3]}
              name="understoodBiology"
              phone={[45, 30, 315, 2]}
            />
            <Prop at={[-10, 330, 270, -10]} layer={4} name="biology" phone={[-24, 300, 165, -10]} />
          </Scene>
        ),
        tone: "violet",
      },
      {
        feature: "study-plan",
        headline: t.rich({
          description:
            "On the School and college page, over a few lessons of a plan. <em> marks the part on its own line.",
          message: "A few lessons <em>at a time.</em>",
          values: { em },
        }),
        lead: t("Each one takes a few minutes, so studying fits between classes."),
        scene: (
          <Scene height={820} phone={614}>
            <Piece
              alt={t(
                "A few lessons of a plan for a linear algebra exam, the next one ready to start.",
              )}
              at={[0, 110, 440, -3]}
              name="stageSchool"
              phone={[30, 30, 320, -2]}
            />
            <Cast at={[415, 450, 235, 6]} layer={4} name="zu-happy" phone={[248, 446, 138, 6]} />
          </Scene>
        ),
        tone: "blue",
      },
      {
        feature: "mock-exams",
        headline: t.rich({
          description:
            "On the School and college page, over a practice exam's review. <em> marks the part on its own line.",
          message: "Know what to go over <em>before the test.</em>",
          values: { em },
        }),
        lead: t(
          "A practice exam shows which questions to go over, starting with the ones you got wrong.",
        ),
        scene: (
          <Scene height={780} phone={520}>
            <Piece
              alt={t("A mock exam’s questions to go over, starting with the one answered wrong.")}
              at={[170, 130, 450, 3]}
              name="mockReview"
              phone={[35, 30, 325, 2]}
            />
            <Cast at={[-14, 420, 230, -6]} layer={4} name="zu-think" phone={[-8, 310, 150, -6]} />
          </Scene>
        ),
        tone: "peach",
      },
      {
        clip: true,
        feature: "writing-feedback",
        headline: t.rich({
          description:
            "On the School and college page, over feedback on a student's essay. <em> marks the part on its own line.",
          message: "Feedback on <em>your essays.</em>",
          values: { em },
        }),
        lead: t("Write an essay and get the next thing to improve, with an example of how."),
        scene: (
          <Scene height={820} phone={560}>
            <Piece
              alt={t("An essay’s next step: how to make its opening say where it’s going.")}
              at={[0, 100, 440, -3]}
              name="writingStructure"
              phone={[30, 30, 320, -2]}
            />
            <Prop at={[405, 450, 230, 8]} layer={4} name="drawing" phone={[285, 460, 105, 8]} />
          </Scene>
        ),
        tone: "mint",
      },
      { ...handsOn, feature: "hands-on-practice", tone: "sky" },
    ],
    mood: "think",
    problem: (
      <Say>
        {t.rich({
          description:
            "The School and college page's problem, then what Zoonk does about it. <back> marks the first part, drawn lighter.",
          message: "<back>Slides, notes and readings pile up.</back> Your plan sorts them out.",
          values: { back },
        })}
      </Say>
    ),
    questions: [
      {
        answer: t(
          "PDF, Word and PowerPoint files, text files, photos, scanned pages, pasted text or a link to a page.",
        ),
        id: "what",
        question: t("What can I upload?"),
      },
      {
        answer: t(
          "Yes. High school, college and university courses all work, from your own material or from the subject’s name.",
        ),
        id: "university",
        question: t("Does it work for university?"),
      },
      freeQuestion,
    ],
    title: t("School and college: a study plan from your class material | Zoonk"),
  };
}
