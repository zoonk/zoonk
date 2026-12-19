import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getFreeQuestion } from "../pages/shared-questions";
import { Plate, Said, Scene, Stem } from "../site-pieces";
import { type SolutionContent, ink } from "../solution-page";

/** Where do I start, does it fit a business like mine, can I ask about mine, and can I use what I have. */
export async function getGrowYourBusinessSolution(): Promise<SolutionContent> {
  const [t, goals, more, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans("grow-your-business"),
    getFreeQuestion(),
  ]);

  return {
    also: {
      cells: [
        {
          alt: t("A question answered wrong in an earlier lesson, back to try again."),
          feature: "mistake-review",
          plate: "mistakeWide",
          what: t("Every miss comes back until you get it right"),
        },
        {
          alt: t("A review question from an earlier lesson."),
          feature: "spaced-review",
          plate: "reviewWide",
          what: t("What you learned returns before you forget it"),
        },
      ],
      span: "half",
    },
    description: t(
      "Tell Zoonk your next step, like your first customers or a bigger audience. It builds a plan of short lessons on what that step takes. Start free.",
    ),
    examples: [
      goals["grow-your-business"],
      more[0].goal,
      more[1].goal,
      t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "bring more people to my hair salon",
      }),
    ],
    ideas: [
      {
        feature: "study-plan",
        headline: t("Your next step, a few lessons at a time."),
        label: t({
          description: "An idea's label on the Grow your business page.",
          message: "One step at a time",
        }),
        lead: t(
          "Tell us the step you’re on, like your first customers. Your plan gives you a few short lessons on what it takes.",
        ),
        scene: (
          <Scene>
            <Said lead={t("I want to")} words={goals["grow-your-business"]} />
            <Stem />
            <Plate
              alt={t("Today’s lessons in a plan to find a business’s first customers.")}
              name="businessPlan"
            />
          </Scene>
        ),
      },
      {
        feature: "short-lessons",
        headline: t("Situations your business will meet."),
        label: t({
          description: "An idea's label on the Grow your business page.",
          message: "The lessons",
        }),
        lead: t(
          "Lessons work through what a business like yours runs into, like where its first customers come from. In many, you decide and see what happens.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t("A lesson step with a chart of where a business’s first customers came from.")}
              name="businessCustomers"
            />
          </Scene>
        ),
      },
      {
        feature: "personal-tutor",
        headline: t("Ask about your own business."),
        label: t({
          description: "An idea's label on the Grow your business page.",
          message: "Your business",
        }),
        lead: t("Ask about your own business, and get an answer that fits it."),
        scene: (
          <Scene>
            <Plate
              alt={t(
                "A learner asks how to find first customers for a home bakery, and the personal tutor answers.",
              )}
              name="businessTutor"
            />
          </Scene>
        ),
      },
      {
        feature: "your-own-material",
        headline: t("Learn from what you’re reading."),
        label: t({
          description: "An idea's label on the Grow your business page.",
          message: "Your material",
        }),
        lead: t("Attach a course, a guide or your own notes, and your plan and lessons follow it."),
        scene: (
          <Scene>
            <Plate
              alt={t("What we understood from a marketing course’s syllabus.")}
              name="businessMaterial"
            />
          </Scene>
        ),
      },
    ],
    mood: "happy",
    promise: t.rich({
      description:
        "The Grow your business page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "Grow your business <em>step by step.</em>",
      values: { em },
    }),
    questions: [
      {
        answer: t(
          "Finding customers, building an audience, selling, pricing, writing for your website, running the numbers. Tell us your next step and the plan follows it.",
        ),
        id: "what",
        question: t("What can I learn?"),
      },
      {
        answer: t(
          "No one can promise that, and we don’t. We teach what’s behind it, like finding customers, making an offer and selling. What you do with them is yours.",
        ),
        id: "customers",
        question: t("Will this get me customers?"),
      },
      freeQuestion,
    ],
    statement: t.rich({
      description:
        "The Grow your business page's statement. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
      message:
        "<ink>You know your business.</ink> Customers, prices and the numbers are a lot to learn while you run it. <ink>Take them one step at a time.</ink>",
      values: { ink },
    }),
    title: t("Grow your business: learn what your next step takes | Zoonk"),
  };
}
