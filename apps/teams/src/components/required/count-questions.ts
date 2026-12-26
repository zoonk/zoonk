import { type Count } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

/** The people a law counts, in its own way. */
export function useCountQuestions(): Record<Count, { detail?: string; question: string }> {
  const t = useExtracted();

  const withSameOwner = t({
    description: "Under a question about how many people work in a company's warehouses.",
    message: "With other companies of the same owner.",
  });

  return {
    company: { question: t("How many people work there?") },
    countedInSpain: {
      detail: t({
        description: "Under a question to a company in Spain about how many people its law counts.",
        message:
          "Count on the last day of June and of December. Add up everybody with a contract of yours, part-time too. People an agency lends you count there, not here. Then add the days people worked on fixed-term contracts that ended in the last 6 months: each 100 days, or part of 100, is 1 more person.",
      }),
      question: t({
        description:
          "A question to a company in Spain, whose law counts fixed-term contracts that ended too.",
        message: "How many people does the law count?",
      }),
    },
    hotelRooms: {
      question: t({
        description: "A question to a hotel or motel in the United States.",
        message: "How many rooms do you have for guests?",
      }),
    },
    inState: {
      question: t({
        description: "A question to a company, about its people in its own state alone.",
        message: "How many of your people work in your state?",
      }),
    },
    inWorkplace: {
      question: t({
        description: "A question to a company with one or more places of work.",
        message: "How many people work in your biggest workplace?",
      }),
    },
    inWorkplaceAtOnce: {
      question: t({
        description:
          "A question to a company in California. Two shifts of 6 people are 6 at the same time.",
        message: "In your fullest workplace, how many people are there at the same time?",
      }),
    },
    peopleWithContractors: {
      question: t({
        description:
          "A question to a small company in the United States, whose law counts contractors too.",
        message: "How many people is it, with the contractors you use regularly?",
      }),
    },
    peopleWithVisitors: {
      question: t({
        description:
          "A question to a company in France, whose fire rules count customers and visitors beside its own people.",
        message: "At its fullest, how many people are in your place, customers too?",
      }),
    },
    screensInPlace: {
      question: t({
        description:
          "A question to a company in Maine about computer screens. Cash registers don't count.",
        message: "How many screens do you have in one place? Leave out cash registers.",
      }),
    },
    shopStaffInState: {
      question: t({
        description:
          "A question to a company in New York. People who clean or guard a shop work in it too.",
        message: "How many of your people work in shops, in all of your state?",
      }),
    },
    warehouseStaffInPlace: {
      detail: withSameOwner,
      question: t({
        description: "A question to a company in New York with warehouses.",
        message: "How many people work in your biggest warehouse?",
      }),
    },
    warehouseStaffInState: {
      detail: withSameOwner,
      question: t({
        description: "A question to a company in New York with warehouses.",
        message: "How many people work in all your warehouses in the state?",
      }),
    },
  };
}
