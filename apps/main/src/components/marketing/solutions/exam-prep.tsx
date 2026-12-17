import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getAiLessonsQuestion, getMockScoreQuestion } from "../pages/shared-questions";
import { Plate, Said, Scene, Stem } from "../site-pieces";
import { type SolutionContent, ink, line } from "../solution-page";

/** The three questions a visitor asks first, the first one open. */
async function getExamPrepQuestions(): Promise<SolutionContent["questions"]> {
  const [t, aiQuestion, scoreQuestion, { exams: examList }] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getMockScoreQuestion(),
    getExampleSet(),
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
    scoreQuestion,
    aiQuestion,
  ];
}

/** What do I study, will it look like the exam, am I ready, and what about what I get wrong. */
export async function getExamPrepSolution(): Promise<SolutionContent> {
  const [t, { exam }, goals, questions] = await Promise.all([
    getExtracted("marketing"),
    getExampleSet(),
    getExampleGoals(),
    getExamPrepQuestions(),
  ]);

  const goal = goals["exam-prep"];
  const { label, more } = exam;

  return {
    also: {
      cells: [
        {
          alt: t("The personal tutor offering to give percentages more room in a plan."),
          feature: "personal-tutor",
          plate: "examTutor",
          what: t("Ask about the question you’re on"),
        },
        {
          alt: t("A speaking task’s estimated band for each criterion."),
          feature: "conversation-practice",
          plate: "examSpeaking",
          what: t("Speaking tasks for language exams"),
        },
        {
          alt: t("A review question from an earlier lesson."),
          feature: "spaced-review",
          plate: "examReview",
          what: t("What you learned returns before you forget it"),
        },
      ],
      span: "third",
    },
    description: t(
      "Tell Zoonk your exam. It puts everything on it into a study plan, what counts most first, brings your mistakes back and times practice exams like the real one. Start free.",
    ),
    examples: [
      goal,
      ...more,
      t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). The exam is the IELTS, an English exam people take in every country, so keep its name; 7 is a band score.",
        message: "get a 7 on the IELTS",
      }),
    ],
    ideas: [
      {
        feature: "study-plan",
        headline: t("Everything on your exam, in order."),
        label: t({ description: "An idea's label on the Exam prep page.", message: "The plan" }),
        lead: t(
          "We read your exam’s official documents and turn every subject into short lessons, with what counts most first.",
        ),
        scene: (
          <Scene>
            <Said lead={t("I want to")} words={goal} />
            <Stem />
            <Plate
              alt={t("Today’s lessons in a study plan for {exam}.", { exam: label })}
              name="examPlan"
            />
          </Scene>
        ),
      },
      {
        feature: "short-lessons",
        headline: t("Questions like the ones you’ll get."),
        label: t({ description: "An idea's label on the Exam prep page.", message: "The lessons" }),
        lead: t("Each lesson works through an example, then asks you one the way your exam would."),
        scene: (
          <Scene>
            <Plate
              alt={t("A worked example that finds a percent change in three steps.")}
              name="examWorked"
            />
            <Stem />
            <Plate
              alt={t("A practice question on percent change, with three answers to choose from.")}
              name="examQuestion"
            />
          </Scene>
        ),
      },
      {
        feature: "mock-exams",
        headline: t("See where you stand before it counts."),
        label: t({
          description: "An idea's label on the Exam prep page.",
          message: "The mock exam",
        }),
        lead: t(
          "Take a timed mock exam. See how you did in each subject and which questions to review.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t("A mock exam result with the overall score and a breakdown by subject.")}
              name="examMock"
            />
          </Scene>
        ),
      },
      {
        feature: "mistake-review",
        headline: t("Every miss returns until it’s fixed."),
        label: t({
          description: "An idea's label on the Exam prep page.",
          message: "The mistakes",
        }),
        lead: t(
          "A question you get wrong returns on another day, and stays in your notebook until you get it right.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t("The mistakes notebook, with the questions you fixed.")}
              name="examNotebook"
            />
          </Scene>
        ),
      },
    ],
    mood: "proud",
    promise: t.rich({
      description:
        "The Exam prep page's headline. <line> marks each sentence, which starts its own line. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "<line>Your exam has a date.</line> <line>Now it has <em>a plan.</em></line>",
      values: { em, line },
    }),
    questions,
    statement: t.rich({
      description:
        "The Exam prep page's statement. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
      message:
        "<ink>The date is set and the syllabus is huge.</ink> Nobody tells you what to study tonight, or where you stand. <ink>Your plan does.</ink>",
      values: { ink },
    }),
    title: t("Exam prep: a study plan for everything on your exam | Zoonk"),
  };
}
