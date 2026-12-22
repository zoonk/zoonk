import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getExperimentIdea } from "../pages/hands-on-practice";
import { getFreeQuestion } from "../pages/shared-questions";
import { Plate, Scene } from "../site-pieces";
import { type SolutionContent, ink } from "../solution-page";

async function getRelatedFeatures(): Promise<SolutionContent["also"]> {
  const t = await getExtracted("marketing");

  return {
    cells: [
      {
        alt: t("The personal tutor explaining why swapping two rows of a matrix is allowed."),
        feature: "personal-tutor",
        plate: "schoolTutor",
        what: t("Ask about the question you’re on"),
      },
      {
        alt: t("A review question from an earlier lesson on writing equations as a matrix."),
        feature: "spaced-review",
        plate: "schoolReview",
        what: t("What you learned returns before you forget it"),
      },
    ],
    span: "half",
  };
}

export async function getSchoolAndCollegeSolution(): Promise<SolutionContent> {
  const [t, also, goals, more, freeQuestion, experiment] = await Promise.all([
    getExtracted("marketing"),
    getRelatedFeatures(),
    getExampleGoals(),
    getMorePlans("school-and-college"),
    getFreeQuestion(),
    getExperimentIdea(),
  ]);

  const goal = goals["school-and-college"];

  return {
    also,
    description: t(
      "Upload your class slides, notes or syllabus, and Zoonk builds a study plan from them: short lessons on what your exam covers, a few at a time. Start free.",
    ),
    examples: [
      goal,
      more[0].goal,
      more[1].goal,
      t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "keep up with my calculus class",
      }),
    ],
    ideas: [
      {
        feature: "your-own-material",
        headline: t("Start from your own notes."),
        label: t({
          description: "An idea's label on the School and college page.",
          message: "Your class",
        }),
        lead: t("Attach your slides, notes or syllabus, and your lessons follow your class."),
        scene: (
          <Scene>
            <Plate
              alt={t("What we understood from a student’s linear algebra lecture notes.")}
              name="schoolMaterial"
            />
          </Scene>
        ),
      },
      {
        feature: "study-plan",
        headline: t("A few lessons at a time."),
        label: t({
          description: "An idea's label on the School and college page.",
          message: "The plan",
        }),
        lead: t("Each one takes a few minutes, so studying fits between classes."),
        scene: (
          <Scene>
            <Plate
              alt={t("Today’s lessons in a plan for a linear algebra exam.")}
              name="schoolPlan"
            />
          </Scene>
        ),
      },
      { ...experiment, feature: "hands-on-practice" },
      {
        feature: "mock-exams",
        headline: t("Know what to go over before the test."),
        label: t({
          description: "An idea's label on the School and college page.",
          message: "Before the test",
        }),
        lead: t(
          "A practice exam shows which questions to go over, starting with the ones you got wrong.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t("A mock exam’s questions to go over, starting with the one answered wrong.")}
              name="schoolMock"
            />
          </Scene>
        ),
      },
      {
        feature: "writing-feedback",
        headline: t("Feedback on your essays."),
        label: t({
          description: "An idea's label on the School and college page.",
          message: "Your essays",
        }),
        lead: t("Write an essay and get the next thing to improve, with an example of how."),
        scene: (
          <Scene>
            <Plate
              alt={t("An essay’s next step: how to make its opening say where it’s going.")}
              name="schoolWriting"
            />
          </Scene>
        ),
      },
    ],
    mood: "think",
    promise: t.rich({
      description:
        "The School and college page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "A plan that follows <em>your class.</em>",
      values: { em },
    }),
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
    statement: t.rich({
      description:
        "The School and college page's statement. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
      message:
        "<ink>The class moves fast.</ink> Slides, notes and readings pile up, and it’s hard to tell what to go over first. <ink>Your plan sorts it out.</ink>",
      values: { ink },
    }),
    title: t("School and college: a study plan from your class material | Zoonk"),
  };
}
