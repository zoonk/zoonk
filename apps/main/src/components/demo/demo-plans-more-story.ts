import "server-only";
import { getExtracted } from "next-intl/server";
import { type MorePlans } from "./demo-plans-story";

export async function getSchoolPlans(): Promise<MorePlans> {
  const t = await getExtracted("marketing");

  return [
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "pass my chemistry test",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Acids and bases",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Chemical reactions",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Balancing equations",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Moles and mass",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "What runs out first",
          }),
        ],
      },
    },
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "write a better history essay",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Citing your sources",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Building an argument",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Reading the question",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Choosing your evidence",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Writing a thesis",
          }),
        ],
      },
    },
  ];
}

export async function getAnythingPlans(): Promise<MorePlans> {
  const t = await getExtracted("marketing");

  return [
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "understand how the economy works",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Inflation",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Supply and demand",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "What sets a price",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "When demand changes",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Why shortages happen",
          }),
        ],
      },
    },
    {
      goal: t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "learn to read music",
      }),
      lessons: {
        next: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Rests",
        }),
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Notes on the staff",
        }),
        titles: [
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "The treble clef",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "How long a note lasts",
          }),
          t({
            description: "A lesson's title in an example study plan on a public page.",
            message: "Counting the beat",
          }),
        ],
      },
    },
  ];
}
