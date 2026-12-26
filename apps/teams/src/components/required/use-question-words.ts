import { type answerLawQuestion } from "@zoonk/core/teams/required/law-list";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useCountQuestions } from "./count-questions";
import { useAmountDetail, useFactQuestions } from "./question-words";

export type Question = NonNullable<z.output<typeof answerLawQuestion.output>["question"]>;
export type Activities = Extract<Question, { kind: "does" }>;

/** Where a city has its state's name, so nobody takes one for the other. */
const CITY_NAMES: Partial<Record<string, string>> = {
  "New York": "New York City",
  "São Paulo": "São Paulo capital",
};

function useActivityQuestion(): (about: Activities["about"]) => string {
  const t = useExtracted();

  return (about) => {
    const questions: Record<typeof about, string> = {
      more: t({
        description:
          "A question to a company, over a short list of what may go with something it just picked, such as making food for a restaurant.",
        message: "And do any of them do this?",
      }),
      tasks: t({
        description:
          "A question to a company about the people who work for it, over a list such as driving forklifts and making food.",
        message: "What do any of your people do?",
      }),
      workplaces: t({
        description:
          "A question to a company about the people who work for it, over a list such as a shop, an office and a warehouse.",
        message: "Where do your people work?",
      }),
    };

    return questions[about];
  };
}

export function useQuestionWords(): (question: Question) => { detail?: string; question: string } {
  const t = useExtracted();
  const facts = useFactQuestions();
  const amountOf = useAmountDetail();
  const counts = useCountQuestions();
  const activities = useActivityQuestion();

  return (question) => {
    if (question.kind === "is") {
      const detail = amountOf(question);
      return { ...facts[question.fact], ...(detail && { detail }) };
    }

    if (question.kind === "count") {
      return counts[question.of];
    }

    if (question.kind === "city") {
      return {
        question: t({
          description:
            "A question to a company in a state whose biggest city has a law of its own. {city} is such as New York City.",
          message: "Do your people work in {city}?",
          values: { city: CITY_NAMES[question.city] ?? question.city },
        }),
      };
    }

    if (question.kind === "does") {
      return { question: activities(question.about) };
    }

    if (question.kind === "riskGrade") {
      return {
        detail: t({
          description:
            "Under a question to a company in Brazil about its grade of risk under the rule NR-4. The CNAE is the code of what a company does, on its CNPJ card.",
          message: "It’s from 1 to 4 and comes from your CNAE. Your accountant knows it.",
        }),
        question: t({
          description: "A question to a company in Brazil about its grade of risk under NR-4.",
          message: "What’s your grade of risk?",
        }),
      };
    }

    return {
      question:
        question.country === "GB"
          ? t({
              description:
                "A question to a company in the United Kingdom, whose nations have laws of their own.",
              message: "Which nation do you work in?",
            })
          : t({
              description:
                "A question to a company in the United States or Brazil, whose states have laws of their own.",
              message: "Which state do you work in?",
            }),
    };
  };
}
