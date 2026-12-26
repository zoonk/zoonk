import { type CompanyFact } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted, useFormatter } from "next-intl";

type Asked = { detail?: string; question: string };

function useAmericanQuestions() {
  const t = useExtracted();

  return {
    billsElectronically: {
      question: t({
        description: "A question to a clinic or another health care company in the United States.",
        message: "Do you, or somebody for you, send bills to health insurers by computer?",
      }),
    },
    coveredByCcpa: {
      question: t({
        description:
          "A question to a company in the United States, whichever its state, about California's privacy law.",
        message: "Do you do business in California, and does its privacy law, the CCPA, cover you?",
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
        message: "Do you handle people’s health records for a clinic, a hospital or an insurer?",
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
          "Does a cleaner, a guard, a housekeeper or room service work with nobody close by, half the time or more?",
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
          "Is there a clinic or hospital close by that would treat anybody who gets hurt at work?",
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
          "Do patients stay overnight, or do you care for people at home, run ambulances or treat addiction?",
      }),
    },
    keepsMassachusettsData: {
      question: t({
        description:
          "A question to a company in the United States, whichever its state, about a law of Massachusetts.",
        message:
          "Do you keep the card, bank account, driver’s license or Social Security number of anybody who lives in Massachusetts?",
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
    takesCards: {
      question: t({
        description: "A question to a company, about its customers' cards.",
        message: "Do your customers pay you by card?",
      }),
    },
  } satisfies Partial<Record<CompanyFact, Asked>>;
}

function useBrazilianQuestions() {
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

function useOtherQuestions() {
  const t = useExtracted();

  return {
    endedContracts: {
      question: t({
        description:
          "A question to a company in Spain, whose law on LGBTI equality counts them. An agency lends people to companies.",
        message:
          "Did anybody’s contract end in the last 6 months, or do you have people from an agency?",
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
    inNis2Scope: {
      detail: t({
        description:
          "Under a question on whether Europe's cybersecurity law, NIS2, covers a company.",
        message:
          "Mostly energy, transport, banks, health, water, digital services, food and some factories, with 50 people or more or over 10 million euros in sales.",
      }),
      question: t({
        description:
          "A question to a company in Europe. NIS2 is a law on cybersecurity, and keeps its name.",
        message: "Is your company under NIS2?",
      }),
    },
    inSapin2Scope: {
      question: t({
        description:
          "A question to a company in France, about the size its law against corruption starts at.",
        message: "Do you have 500 people or more, and sell over 100 million euros a year?",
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
    usesHiringAi: {
      question: t({
        description: "A question to a company in Europe about hiring.",
        message: "Do you use AI to pick or rank people when you hire?",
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
