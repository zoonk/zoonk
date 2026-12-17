import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getExtracted } from "next-intl/server";
import { getExampleTargetLanguage } from "./demo-certificate-story";
import { getAnythingPlans, getSchoolPlans } from "./demo-plans-more-story";

/** A plan's goal, as the visitor would write it after "I want to", and the lessons it opens on. */
export type ExamplePlan = { goal: string; lessons: ExampleLessons };

/** A solution's other example goals, after its first one: the chips that swap its plan. */
export type MorePlans = readonly [ExamplePlan, ExamplePlan];

export type MorePlansSolution =
  | "career-change"
  | "grow-your-business"
  | "language-learning"
  | "learn-anything"
  | "school-and-college";

async function getLanguagePlans(): Promise<MorePlans> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  const language = new Intl.DisplayNames([locale], { type: "language" }).of(
    getExampleTargetLanguage(locale),
  );

  return [
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). {language} is a language's name, such as “Spanish”.",
        message: "speak {language} in work meetings",
        values: { language: language ?? "" },
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Writing a work email",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Meetings",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Opening a meeting",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Giving your opinion",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Asking someone to repeat",
          }),
        ],
      },
    },
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). {language} is a language's name, such as “Spanish”.",
        message: "get by in {language} on a trip",
        values: { language: language ?? "" },
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "At the restaurant",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Arriving",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "At the airport",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Checking in at the hotel",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Asking for directions",
          }),
        ],
      },
    },
  ];
}

async function getCareerPlans(): Promise<MorePlans> {
  const t = await getExtracted("marketing");

  return [
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "become a UX designer",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Wireframes",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "User research",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Talking to users",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Turning notes into findings",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Writing a research summary",
          }),
        ],
      },
    },
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "become a software developer",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Functions",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Your first program",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Variables",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Making decisions with if",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Repeating with loops",
          }),
        ],
      },
    },
  ];
}

async function getBusinessPlans(): Promise<MorePlans> {
  const t = await getExtracted("marketing");

  return [
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "sell my crafts online",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Your first ad",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Your online shop",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Photos that sell",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Writing product descriptions",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Pricing with shipping",
          }),
        ],
      },
    },
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "manage my restaurant’s money",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Cash flow",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Costs and prices",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "What each dish costs to make",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Fixed and variable costs",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Setting menu prices",
          }),
        ],
      },
    },
  ];
}

const MORE_PLANS: Readonly<Record<MorePlansSolution, () => Promise<MorePlans>>> = {
  "career-change": getCareerPlans,
  "grow-your-business": getBusinessPlans,
  "language-learning": getLanguagePlans,
  "learn-anything": getAnythingPlans,
  "school-and-college": getSchoolPlans,
};

export function getMorePlans(slug: MorePlansSolution): Promise<MorePlans> {
  return MORE_PLANS[slug]();
}

/** The plan a file starts: its chapter, the next lessons from it, then the chapter after. */
export async function getMaterialPlan(goal: string, title: string): Promise<ExamplePlan> {
  const t = await getExtracted("marketing");

  return {
    goal,
    lessons: {
      next: t({
        description:
          "A lesson's title in an example study plan built from a biology file, on a public page.",
        message: "How cells divide",
      }),
      title,
      titles: [
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "What a cell is made of",
        }),
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "The cell membrane",
        }),
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "How cells get energy",
        }),
      ],
    },
  };
}
