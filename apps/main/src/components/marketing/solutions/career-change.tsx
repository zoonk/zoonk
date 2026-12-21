import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getAiLessonsQuestion } from "../pages/shared-questions";
import { Plate, Said, Scene, Stem } from "../site-pieces";
import { type SolutionContent, ink } from "../solution-page";

async function getRelatedFeatures(): Promise<SolutionContent["also"]> {
  const t = await getExtracted("marketing");

  return {
    cells: [
      {
        alt: t("A question answered wrong in an earlier lesson, back to try again."),
        feature: "mistake-review",
        plate: "mistakeWide",
        what: t("Every miss comes back until you get it right"),
      },
      {
        alt: t("The personal tutor giving another example of joining two tables with SQL."),
        feature: "personal-tutor",
        plate: "careerTutor",
        what: t("Ask about the question you’re on"),
      },
    ],
    span: "half",
  };
}

async function getCareerQuestions(): Promise<SolutionContent["questions"]> {
  const [t, aiQuestion] = await Promise.all([getExtracted("marketing"), getAiLessonsQuestion()]);

  return [
    {
      answer: t(
        "Any career you can study toward, such as data analysis, design, programming, marketing or nursing. Tell us the job and we build the plan around what it asks for.",
      ),
      id: "which-careers",
      question: t("Which careers can I plan for?"),
    },
    {
      answer: t(
        "We can’t promise a job. We teach what the job asks for and show how far you’ve come. The applications and interviews are yours.",
      ),
      id: "job",
      question: t("Will this get me a job?"),
    },
    aiQuestion,
  ];
}

export async function getCareerChangeSolution(): Promise<SolutionContent> {
  const [t, also, goals, more, questions] = await Promise.all([
    getExtracted("marketing"),
    getRelatedFeatures(),
    getExampleGoals(),
    getMorePlans("career-change"),
    getCareerQuestions(),
  ]);

  return {
    also,
    description: t(
      "Tell Zoonk the job you want. It builds a plan of what that job asks for, in order, skips what you already know and gives you a few short lessons at a time. Start free.",
    ),
    examples: [
      goals["career-change"],
      more[0].goal,
      more[1].goal,
      t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "become a project manager",
      }),
    ],
    ideas: [
      {
        feature: "study-plan",
        headline: t("What the job asks for, in order."),
        label: t({
          description:
            "An idea's label on the Career change page: what a new job asks you to know.",
          message: "The job",
        }),
        lead: t(
          "Tell us the job you want. Your plan covers what it asks for, a few short lessons at a time.",
        ),
        scene: (
          <Scene>
            <Said lead={t("I want to")} words={goals["career-change"]} />
            <Stem />
            <Plate
              alt={t("The first lessons of a plan to become a data analyst.")}
              name="careerPlan"
            />
          </Scene>
        ),
      },
      {
        feature: "short-lessons",
        headline: t("Learn with the work itself."),
        label: t({
          description:
            "An idea's label on the Career change page: learning by doing the job's work.",
          message: "The work",
        }),
        lead: t("Lessons use what the job uses, like a real query and the table it returns."),
        scene: (
          <Scene>
            <Plate
              alt={t("A lesson step that joins two tables with SQL, and its result.")}
              name="careerSql"
            />
          </Scene>
        ),
      },
      {
        feature: "hands-on-practice",
        headline: t("Practice asking your team for help."),
        label: t("Public speaking"),
        lead: t(
          "Record a short request. See what we heard and which words made the next step clear.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t(
                "A recorded request with the last question underlined and its effect explained.",
              )}
              name="practiceSpeech"
            />
          </Scene>
        ),
      },
      {
        feature: "skip-what-you-know",
        headline: t("Skip what you already know."),
        label: t({
          description: "An idea's label on the Career change page: what the learner already knows.",
          message: "What you know",
        }),
        lead: t("A short test finds what you know, and your plan skips those lessons."),
        scene: (
          <Scene>
            <Plate
              alt={t("A short test passed, and the lessons it lets you skip.")}
              name="careerTestOut"
            />
          </Scene>
        ),
      },
      {
        feature: "certificates",
        headline: t("Proof of what you learned."),
        label: t({
          description: "An idea's label on the Career change page: something to show an employer.",
          message: "The proof",
        }),
        lead: t(
          "Finish a course and get a certificate with your name on it, on a page you can share.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t("A certificate of completion with the learner’s name.")}
              name="homeCertificate"
            />
          </Scene>
        ),
      },
    ],
    mood: "happy",
    promise: t.rich({
      description:
        "The Career change page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "Get ready for <em>your next job.</em>",
      values: { em },
    }),
    questions,
    statement: t.rich({
      description:
        "The Career change page's statement. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
      message:
        "<ink>You know the job you want.</ink> What to learn first, and what you can skip, is the hard part. <ink>Your plan works that out.</ink>",
      values: { ink },
    }),
    title: t("Career change: a study plan for the job you want | Zoonk"),
  };
}
