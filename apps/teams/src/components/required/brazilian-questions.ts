import { type CompanyFact } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

export type Asked = { detail?: string; question: string };

export function useBrazilianQuestions() {
  const t = useExtracted();

  return {
    bigFuelSite: {
      question: t({
        description: "A question to a company in Brazil that sells or keeps fuel or gas.",
        message: "Do you bottle gas, or keep more than 60 tons of gas or 5 million liters of fuel?",
      }),
    },
    hasCipa: {
      question: t({
        description:
          "A question to a company in Brazil. CIPA is the safety committee people there elect, and keeps its name.",
        message: "Does your company have a CIPA?",
      }),
    },
    hasNr5Representative: {
      question: t({
        description:
          "A question to a small company in Brazil without a safety committee (CIPA), where one person does its job under the rule NR-5.",
        message: "Did you name somebody for NR-5, at a workplace without a CIPA?",
      }),
    },
    hasPayGap: {
      question: t({
        description:
          "A question to a company in Brazil with 100 employees or more, about the report on wages it publishes twice a year.",
        message: "Did your wage report show that women and men aren’t paid the same?",
      }),
    },
    inLargeBuilding: {
      question: t({
        description: "A question to a company in the state of São Paulo, about its fire rules.",
        message: "Is your building over 750 m², over 12 meters tall, or for more than 250 people?",
      }),
    },
    isFirstCipa: {
      question: t({
        description:
          "A question to a company in Brazil. CIPA is the safety committee people there elect, and keeps its name.",
        message: "Is it your first CIPA?",
      }),
    },
    keepsMuchFuel: {
      detail: t({
        description:
          "Under a question to a company in Brazil on whether it keeps more than 1 ton of gas.",
        message: "A few kitchen cylinders are less than that.",
      }),
      question: t({
        description: "A question to a company in Brazil where people work close to fuel or gas.",
        message: "Do you sell fuel, or keep more than 1 ton of gas or 1,000 liters of fuel?",
      }),
    },
    sellsManyHomes: {
      question: t({
        description:
          "A question to a company in Brazil that does accounting or sells homes. Only real estate is asked for training.",
        message:
          "Do you sell homes, with more than 10 employees, R$ 1 million a year or 5 sales a month?",
      }),
    },
    servedBySesmt: {
      detail: t({
        description: "Under a question on whether a company in Brazil has a SESMT.",
        message: "It’s the team of safety engineers, technicians and doctors a larger company has.",
      }),
      question: t({
        description:
          "A question to a company in Brazil. SESMT is a safety team, and keeps its name.",
        message: "Does a SESMT look after all your workplaces?",
      }),
    },
    usesXrays: {
      question: t({
        description: "A question to a clinic, a dentist or a lab in Brazil.",
        message: "Do you take X-rays, or do other scans with radiation?",
      }),
    },
  } satisfies Partial<Record<CompanyFact, Asked>>;
}
