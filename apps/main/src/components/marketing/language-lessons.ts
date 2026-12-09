import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getExtracted } from "next-intl/server";

type LanguageExample = { lessons: ExampleLessons; name: string };

async function getLondonExample(): Promise<LanguageExample> {
  const t = await getExtracted("marketing");

  return {
    lessons: {
      next: t({
        description: "A topic for learning English before moving to London.",
        message: "Your first day at work",
      }),
      title: t({
        description: "A topic for learning English before moving to London.",
        message: "Renting a flat",
      }),
      titles: [
        t("Words for a flat"),
        t({
          description: "A lesson of a language course: asking what a flat costs a month.",
          message: "Asking about the rent",
        }),
        t("Present perfect"),
      ],
    },
    name: t({ description: "Use your language's name for London.", message: "English for London" }),
  };
}

async function getMexicoCityExample(): Promise<LanguageExample> {
  const t = await getExtracted("marketing");

  return {
    lessons: {
      next: t({
        description: "A topic for learning Spanish before moving to Mexico City.",
        message: "At the market",
      }),
      title: t({
        description: "A topic for learning Spanish before moving to Mexico City.",
        message: "Renting an apartment",
      }),
      titles: [
        t("Words for an apartment"),
        t({
          description: "A lesson of a language course: asking what a flat costs a month.",
          message: "Asking about the rent",
        }),
        t({
          description: "A Spanish grammar topic: keep “ser” and “estar” in Spanish.",
          message: "Ser and estar",
        }),
      ],
    },
    name: t({
      description: "An example goal's name. Use your language's name for Mexico City.",
      message: "Spanish for Mexico City",
    }),
  };
}

export async function getLanguageExample(): Promise<LanguageExample> {
  const { move } = await getExampleSet();
  return move === "mexico-city" ? getMexicoCityExample() : getLondonExample();
}
