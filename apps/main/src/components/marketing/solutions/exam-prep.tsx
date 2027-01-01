import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { VideoPaper } from "@zoonk/learn/how-it-works/course-papers";
import { MissedPaper } from "@zoonk/learn/how-it-works/papers";
import { PaperSheet, Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { HeroGoal } from "../hero-goal";
import { getExamOrderIdea } from "../pages/exam-order-idea";
import { getAiLessonsQuestion, getSwitchQuestion } from "../pages/shared-questions";
import { Cast, Piece, Prop } from "../poster-art";
import { type SolutionContent } from "../solution-page";
import { getUsualWords } from "../usual-words";
import { ExamCost } from "./exam-cost";

async function getExamPrepQuestions(): Promise<SolutionContent["questions"]> {
  const [t, aiQuestion, { exams: examList }, switchQuestion] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getExampleSet(),
    getSwitchQuestion(),
  ]);

  return [
    {
      answer: t({
        description: "{exams} lists exams people in the reader's country study for.",
        message:
          "Any exam, such as {exams}. We read the exam’s official documents to get its subjects, format and dates. If we can’t find them, you can upload the syllabus or the guide you study from.",
        values: { exams: examList },
      }),
      id: "which-exams",
      question: t("Which exams can I study for?"),
    },
    switchQuestion,
    aiQuestion,
  ];
}

/** The exam itself opens the page: a timed question, with a lesson and the tutor at its sides. */
async function ExamHero() {
  const [t, { exam }, goals] = await Promise.all([
    getExtracted("marketing"),
    getExampleSet(),
    getExampleGoals(),
  ]);

  const goal = goals["exam-prep"];

  return (
    <CenterHero
      clip
      scene={
        <Scene height={680} phone={540} width={1440}>
          <Cast eager at={[985, -38, 210, 8]} layer={1} name="zu-think" phone={null} />
          <Piece
            eager
            alt={t("A lesson on averages: three friends share their stickers equally.")}
            at={[170, 100, 350, -6]}
            name="lessonAverage"
            phone={[-140, 90, 230, -7]}
          />
          <Piece
            eager
            alt={t("The personal tutor offering to give percentages more room in a plan.")}
            at={[920, 146, 350, 6]}
            name="tutorPractice"
            phone={[300, 100, 230, 7]}
          />
          <Piece
            eager
            alt={t("A question in a timed mock exam, with its clock at the top.")}
            at={[520, 60, 400]}
            layer={3}
            name="mock"
            phone={[45, 30, 300]}
          />
          <Prop
            eager
            at={[14, 380, 200, -10]}
            layer={4}
            name="history"
            phone={[-8, 370, 110, -10]}
          />
          <Prop
            eager
            at={[1200, 400, 210, 10]}
            layer={4}
            name="mathematics"
            phone={[290, 380, 105, 10]}
          />
        </Scene>
      }
      size="hero"
      title={t.rich({
        description:
          "The Exam prep page's headline, in two sentences. <em> marks the second, on its own line.",
        message: "Your exam has a date. <em>Now it has a plan.</em>",
        values: { em },
      })}
      tone="blue"
    >
      <HeroGoal
        choices={[
          goal,
          ...exam.more,
          t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). The exam is the IELTS, an English exam people take in every country, so keep its name; 7 is a band score.",
            message: "get a 7 on the IELTS",
          }),
        ]}
        example={goal}
      />
    </CenterHero>
  );
}

/** What do I study, will it look like the exam, am I ready, and what about what I get wrong. */
export async function getExamPrepSolution(): Promise<SolutionContent> {
  const [t, goals, questions, order, usual] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getExamPrepQuestions(),
    getExamOrderIdea(),
    getUsualWords(),
  ]);

  return {
    also: ["personal-tutor", "conversation-practice", "spaced-review", "trickster"],
    closing: t.rich({
      description:
        "The Exam prep page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "Which exam <em>is next?</em>",
      values: { em },
    }),
    cost: (side) => <ExamCost {...side} />,
    description: t(
      "Tell Zoonk your exam. It puts everything on it into a study plan, what counts most first, brings your mistakes back and times practice exams like the real one. Start free.",
    ),
    example: goals["exam-prep"],
    hero: <ExamHero />,
    ideas: [
      { ...order, feature: "study-plan", tone: "sky" },
      {
        feature: "short-lessons",
        headline: usual.watch,
        lead: t(
          "See how it works and try it yourself, then answer a question like one on your exam.",
        ),
        scene: (
          <Scene height={860} phone={600}>
            <PaperSheet at={[250, 60, 370, 7]} phone={[130, 14, 250, 7]}>
              <VideoPaper />
            </PaperSheet>
            <Piece
              alt={t("A lesson on averages: drag a pile of stickers until everyone gets 8.")}
              at={[-20, 170, 380, -4]}
              layer={3}
              name="lessonAverageTry"
              phone={[4, 82, 262, -4]}
            />
            <Piece
              alt={t("An exam question on averages, answered right.")}
              at={[270, 500, 340, 3]}
              layer={4}
              name="lessonAverageQuestion"
              phone={[140, 330, 238, 3]}
            />
          </Scene>
        ),
        tone: "peach",
      },
      {
        feature: "mock-exams",
        headline: t.rich({
          description:
            "On the Exam prep page, over a mock exam's result. <em> marks the part on its own line.",
          message: "See where you stand <em>before it counts.</em>",
          values: { em },
        }),
        lead: t(
          "Take a timed mock exam. See how you did in each subject and which questions to review.",
        ),
        scene: (
          <Scene height={880} phone={600}>
            <Piece
              alt={t("A mock exam result with the overall score and a breakdown by subject.")}
              at={[0, 90, 420, -4]}
              name="mockResult"
              phone={[8, 30, 300, -3]}
            />
            <Piece
              alt={t("Questions to review after a mock exam, including a correct guess.")}
              at={[180, 390, 400, 3]}
              layer={3}
              name="mockReview"
              phone={[80, 230, 300, 3]}
            />
          </Scene>
        ),
        tone: "blue",
      },
      {
        feature: "mistake-review",
        headline: usual.mistakes,
        lead: t(
          "A question you get wrong returns on another day, and stays in your notebook until you get it right.",
        ),
        scene: (
          <Scene height={820} phone={560}>
            <PaperSheet at={[-20, 90, 400, -6]} phone={[4, 20, 262, -6]}>
              <MissedPaper />
            </PaperSheet>
            <Piece
              alt={t("The mistakes notebook, with the questions you fixed.")}
              at={[180, 190, 400, 3]}
              layer={3}
              name="notebook"
              phone={[92, 92, 276, 3]}
            />
          </Scene>
        ),
        tone: "violet",
      },
    ],
    mood: "proud",
    questions,
    title: t("Exam prep: a study plan for everything on your exam | Zoonk"),
  };
}
