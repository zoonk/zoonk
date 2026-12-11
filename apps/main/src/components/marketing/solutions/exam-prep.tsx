import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleExams } from "@/lib/public/examples/exams";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getAiLessonsQuestion } from "../pages/shared-questions";
import { Plate, Said, Scene, Stem } from "../site-pieces";
import { type SolutionContent, ink, line } from "../solution-page";

/** The three questions a visitor asks first, the first one open. */
async function getExamPrepQuestions(): Promise<SolutionContent["questions"]> {
  const [t, aiQuestion, { exams: examList }] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getExampleSet(),
  ]);

  return [
    {
      answer: t({
        description: "{exams} lists exams people in the reader's country study for.",
        message:
          "Any exam, such as {exams}. We read the exam's official documents to get its subjects, format and dates. If we can't find them, you can upload the syllabus or the guide you study from.",
        values: { exams: examList },
      }),
      id: "which-exams",
      question: t("Which exams can I study for?"),
    },
    {
      answer: t(
        "No. It's our estimate from your answers on a practice exam, shown as a range. It tells you where you stand and what to study next, and it isn't an official score.",
      ),
      id: "estimate",
      question: t("Is the estimated score my real score?"),
    },
    aiQuestion,
  ];
}

/** What do I study, will it look like the exam, am I ready, and what about what I get wrong. */
export async function getExamPrepSolution(): Promise<SolutionContent> {
  const [t, locale, goals, questions] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getExamPrepQuestions(),
  ]);

  const goal = goals["exam-prep"];
  const [first, second, third] = getExampleExams({ firstGoal: goal, locale });

  return {
    also: {
      cells: [
        {
          alt: t("The personal tutor offering to give percentages more room in a plan."),
          feature: "personal-tutor",
          plate: "examTutor",
          what: t("Ask about the question you're on"),
        },
        {
          alt: t("A speaking task's estimated band for each criterion."),
          feature: "conversation-practice",
          plate: "examSpeaking",
          what: t("Your exam's speaking tasks, out loud"),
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
      second.goal,
      third.goal,
      t({
        description:
          "An example goal written after “I want to”, on a public page: an English exam people take in many countries, with a band score of 7.",
        message: "get a 7 on the IELTS",
      }),
    ],
    ideas: [
      {
        feature: "study-plan",
        headline: t("Everything on your exam, in order."),
        label: t({ description: "An idea's label on the Exam prep page.", message: "The plan" }),
        lead: t(
          "We read your exam's official documents and turn every subject into short lessons, with what counts most first.",
        ),
        scene: (
          <Scene>
            <Said lead={t("I want to")} words={goal} />
            <Stem />
            <Plate
              alt={t("Today's lessons in a study plan for {exam}.", { exam: first.label })}
              name="examPlan"
            />
          </Scene>
        ),
      },
      {
        feature: "short-lessons",
        headline: t("Questions like the ones you'll get."),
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
          "A full mock exam with the real sections and clock gives you an estimated score, overall and for each part.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t("A mock exam's estimated score, overall and by subject.")}
              name="examMock"
            />
          </Scene>
        ),
      },
      {
        feature: "mistake-review",
        headline: t("Every miss returns until it's fixed."),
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
