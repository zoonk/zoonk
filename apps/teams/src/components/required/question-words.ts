import { type CompanyFact } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted, useFormatter } from "next-intl";
import { type Asked, useBrazilianQuestions } from "./brazilian-questions";

function useAmericanQuestions() {
  const t = useExtracted();

  return {
    coveredByCcpa: {
      question: t({
        description:
          "A question to a company in the United States, whichever its state, about California's privacy law.",
        message: "Do you do business in California, and does its privacy law, the CCPA, cover you?",
      }),
    },
    dealsWithInsurersOnline: {
      question: t({
        description:
          "A question to a clinic, a pharmacy or another health care company in the United States.",
        message:
          "Do you, or somebody for you, bill health insurers by computer, or check with them if a patient is covered?",
      }),
    },
    followsSafetyProgram: {
      detail: t({
        description:
          "Under a question to a company in California about its written safety program.",
        message:
          "California asks every company for one. It’s called an Injury and Illness Prevention Program.",
      }),
      question: t({
        description:
          "A question to a company in California about its Injury and Illness Prevention Program.",
        message: "Do you have a written safety program, and do you follow it?",
      }),
    },
    handlesHealthRecords: {
      question: t({
        description: "A question to a company that isn't a clinic or a hospital.",
        message:
          "Are you a health insurer, or do you handle people’s health records for one, for a clinic or for a hospital?",
      }),
    },
    hasExtinguishers: {
      question: t({
        description: "A question to a company in the United States.",
        message: "Do you have fire extinguishers your people may use?",
      }),
    },
    hasLoneWorkers: {
      question: t({
        description:
          "A question to a hotel, a shop or a cleaning or security company in Washington State.",
        message:
          "Does a cleaner, a guard, a housekeeper or room service ever work where two coworkers couldn’t come right away without being called, or alone half the time or more?",
      }),
    },
    hasSafetyCommittee: {
      question: t({
        description: "A question to a company in New York, where people may set one up themselves.",
        message: "Did your people set up a safety committee?",
      }),
    },
    helpNearby: {
      question: t({
        description:
          "A question to a company in the United States. No means somebody there has to know first aid.",
        message:
          "Is there an infirmary, a clinic or a hospital close by that would treat anybody who gets hurt at work?",
      }),
    },
    hospitalOrHomeCare: {
      detail: t({
        description: "Under a question to a health care company in California.",
        message: "An ordinary clinic or a dentist isn’t one of these.",
      }),
      question: t({
        description: "A question to a health care company in California.",
        message:
          "Do patients stay overnight, or do you care for people at home, drive patients, treat addiction or treat people in jail?",
      }),
    },
    isGroceryStore: {
      question: t({
        description: "A question to a company in California that sells food.",
        message: "Are you a grocery store or a convenience store?",
      }),
    },
    keepsHealthInformation: {
      detail: t({
        description: "Under a question to a company in Texas about people's health information.",
        message: "A site or an app counts too. Files on your own staff don’t.",
      }),
      question: t({
        description:
          "A question to a company in Texas, whose privacy law covers more than clinics.",
        message: "Do you keep or use information about people’s health for your work?",
      }),
    },
    keepsMassachusettsData: {
      question: t({
        description:
          "A question to a company in the United States, whichever its state, about a law of Massachusetts.",
        message:
          "Do you keep or handle the name of anybody who lives in Massachusetts together with their card, bank account, driver’s license, state ID or Social Security number?",
      }),
    },
    openToPublic: {
      question: t({
        description: "A question to a small workplace in California.",
        message: "Can the public walk in where you work?",
      }),
    },
    paysTippedWage: {
      question: t({
        description:
          "A question to a company in Washington, D.C., where the law allows a lower wage for people who get tips.",
        message: "Do you pay anybody the lower wage for people who get tips?",
      }),
    },
    screensForInfections: {
      detail: t({
        description:
          "Under a question to a dentist or a specialist in California. All of it has to be true for the rule to leave them out.",
        message:
          "Say yes only if your written safety program says how you check patients first, and your people are trained in it.",
      }),
      question: t({
        description:
          "A question to a health care company in California about tuberculosis, flu and the like.",
        message:
          "Are you a dentist or a specialist who sends elsewhere any patient who may have an illness that travels by air?",
      }),
    },
    sellsOnlyPackagedFood: {
      question: t({
        description: "A question to a company in the United States that sells food.",
        message: "Does all the food you sell come already packaged by somebody else?",
      }),
    },
    takesCards: {
      question: t({
        description: "A question to a company, about its customers' cards.",
        message: "Do your customers pay you by card?",
      }),
    },
  } satisfies Partial<Record<CompanyFact, Asked>>;
}

function useOtherQuestions() {
  const t = useExtracted();

  return {
    caresForUnderFives: {
      question: t({
        description: "A question to a school, a nursery or other day care in England.",
        message: "Do you look after children under 5, in a school too?",
      }),
    },
    drinksThere: {
      question: t({
        description:
          "A question to a company in France that serves or sells alcohol. A shop that sells it to take away says no.",
        message: "Do people drink the alcohol at your place?",
      }),
    },
    endedContracts: {
      question: t({
        description:
          "A question to a company in Spain, whose law on LGBTI equality counts them. A fixed-term contract has its last day in it.",
        message: "Did anybody’s fixed-term contract end in the last 6 months?",
      }),
    },
    guardsNeedLicence: {
      question: t({
        description:
          "A question to a company in the United Kingdom with guards. Yes means they need a license there.",
        message:
          "Do your guards work for other companies, or at the door of a place that sells alcohol?",
      }),
    },
    hasCse: {
      question: t({
        description:
          "A question to a company in France. The CSE is the staff committee people there elect, and keeps its name.",
        message: "Does your company have a CSE?",
      }),
    },
    hasDataOfficer: {
      question: t({
        description: "A question to a company in Europe, about its data protection officer.",
        message: "Do you have a data protection officer?",
      }),
    },
    hasPeopleUnder18: {
      question: t({
        description:
          "A question to a company in Germany, whose law teaches young people about dangers at work more often.",
        message: "Does anybody under 18 work there, an apprentice too?",
      }),
    },
    inNis2Scope: {
      detail: t({
        description:
          "Under a question on whether Europe's cybersecurity law, NIS2, covers a company.",
        message:
          "Energy, transport, banks, health, water, waste, post, chemicals, digital services, food factories and wholesalers, and some other factories. They count from 50 people, or from 10 million euros a year in sales and assets. Some digital services count at any size. The law is called NIS2.",
      }),
      question: t({
        description: "A question to a company in Europe, about the European law on cybersecurity.",
        message: "Are you one of the companies Europe asks for stronger cybersecurity?",
      }),
    },
    inSapin2Scope: {
      question: t({
        description:
          "A question to a company in France, about the size its law against corruption starts at.",
        message:
          "With the other companies of your group, are you 500 people or more, with over 100 million euros a year in sales?",
      }),
    },
    largeUkOrganization: {
      question: t({
        description: "A question to a company in the United Kingdom. Two of three make it large.",
        message:
          "Are two of these true: over £36 million in sales, over £18 million in assets, over 250 people?",
      }),
    },
    needsFirstAiders: {
      question: t({
        description:
          "A question to a company in the United Kingdom about what its own look at first aid found.",
        message: "Does your work need trained first-aiders, not only somebody in charge?",
      }),
    },
    registeredWithCqc: {
      question: t({
        description:
          "A question to a company in England. The Care Quality Commission, or CQC, checks clinics, dentists and care homes.",
        message: "Is it registered with the Care Quality Commission?",
      }),
    },
    runsDayCare: {
      question: t({
        description: "A question to a school or a day care in the United Kingdom.",
        message: "Do you look after children outside school lessons, in a nursery or a club?",
      }),
    },
    sellsAlcoholAtNight: {
      question: t({
        description:
          "A question to a company in France that sells alcohol, whose law asks a permit for it.",
        message: "Do you sell alcohol to take away between 10 at night and 8 in the morning?",
      }),
    },
    usesHiringAi: {
      question: t({
        description: "A question to a company in Europe about hiring.",
        message: "Do you use AI to pick or rank people when you hire?",
      }),
    },
    usesSharps: {
      question: t({
        description:
          "A question to a clinic, a dentist, a lab or a care home in the United Kingdom.",
        message: "Do your people use needles, scalpels or other sharps on patients?",
      }),
    },
  } satisfies Partial<Record<CompanyFact, Asked>>;
}

export function useFactQuestions(): Record<CompanyFact, Asked> {
  return { ...useAmericanQuestions(), ...useBrazilianQuestions(), ...useOtherQuestions() };
}

/** Under a question about an amount a law moves every so often, as it is today. */
export function useAmountDetail(): (asked: {
  amount?: number | null;
  fact: CompanyFact;
}) => string {
  const t = useExtracted();
  const format = useFormatter();

  return (asked) => {
    const { amount, fact } = asked;

    if (!amount || fact !== "coveredByCcpa") {
      return "";
    }

    return t({
      description:
        "Under a question on whether California's privacy law covers a company. Each of the three is enough. {amount} is in dollars, such as $26,625,000, and changes every two years.",
      message:
        "Any one is enough: over {amount} in sales last year, the data of 100,000 people or homes there bought, sold or shared in a year, or half of your money or more from selling or sharing data.",
      values: {
        amount: format.number(amount, {
          currency: "USD",
          maximumFractionDigits: 0,
          style: "currency",
        }),
      },
    });
  };
}
