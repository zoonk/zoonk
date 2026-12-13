import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { getExtracted } from "next-intl/server";
import { getExampleTargetLanguage } from "./demo-certificate-story";

/** What a character says, in the language the visitor would practice: Spanish, or English on the Spanish page. */
const SPOKEN = {
  en: {
    better: "Could you tell me how much the rent is, please?",
    hints: ["How much is the rent?", "Is the electricity included?", "When could I move in?"],
    openingLine: "Hi, you're here about the flat? Come in!",
    said: "How much is rent?",
    wentWell: ["Is the electricity included?", "I'd like to see the bedroom."],
  },
  es: {
    better: "¿Me podría decir cuánto es la renta, por favor?",
    hints: ["¿Cuánto es la renta?", "¿Incluye la luz?", "¿Cuándo me podría mudar?"],
    openingLine: "¡Hola! ¿Vienes a ver el departamento? ¡Pásale!",
    said: "¿Cuánto renta?",
    wentWell: ["¿Incluye la luz?", "Me gustaría ver la recámara."],
  },
} as const;

const IELTS_TURNS = {
  evidence: "I usually go to the park near my house, because it's quiet and green.",
};

/** A practice call with a landlord, before it starts (`ready`) or with its feedback (`completed`). */
export async function getCallStory({
  completed,
}: {
  completed: boolean;
}): Promise<LanguageConversationView> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const targetLanguage = getExampleTargetLanguage(locale);
  const spoken = SPOKEN[targetLanguage];

  return {
    challenge: null,
    character: {
      name: targetLanguage === "en" ? "Emma" : "Lucía",
      place:
        targetLanguage === "en"
          ? t({
              description: "The city name London, where an example practice call is set.",
              message: "London",
            })
          : t({
              description: "The city name Mexico City, where an example practice call is set.",
              message: "Mexico City",
            }),
      role: t({
        description:
          "The role of a woman (Emma or Lucía) in an example practice call on a public page: she rents out a flat.",
        message: "Landlord",
      }),
    },
    exam: null,
    examTask: null,
    goalId: null,
    hints: [...spoken.hints],
    id: "00000000-0000-4000-8000-0000000004a1",
    kind: "practice",
    level: "B1",
    locked: false,
    minutes: 3,
    objectives: [
      {
        description: "",
        label: t({
          description:
            "A goal of an example practice call on a public page, worded like the call's other goals (“Ask how much the rent is”, “Agree on a day to move in”).",
          message: "Ask how much the rent is",
        }),
        met: true,
      },
      {
        description: "",
        label: t({
          description:
            "A goal of an example practice call on a public page, worded like the call's other goals (“Ask how much the rent is”, “Agree on a day to move in”).",
          message: "Ask what the rent includes",
        }),
        met: true,
      },
      {
        description: "",
        label: t({
          description:
            "A goal of an example practice call on a public page, worded like the call's other goals (“Ask how much the rent is”, “Agree on a day to move in”).",
          message: "Agree on a day to move in",
        }),
        met: false,
      },
    ],
    openingLine: spoken.openingLine,
    result: completed
      ? {
          brainPower: 40,
          feedback: {
            encouragement: t({
              description:
                "Encouragement after an example practice call on a public page, from the app to the learner.",
              message: "You kept the conversation going and asked clear questions.",
            }),
            improve: {
              better: spoken.better,
              said: spoken.said,
              why: t({
                description:
                  "Why a phrasing is better, after an example practice call on a public page.",
                message:
                  "A full question sounds more natural, and “please” is polite with a stranger.",
              }),
            },
            kind: "call",
            missedGoals: [],
            pronunciation: [],
            wentWell: [...spoken.wentWell],
          },
          passed: true,
          spokenSeconds: 140,
          stars: 2,
        }
      : null,
    runningMockId: null,
    situation: t({
      description: "The situation of an example practice call on a public page.",
      message: "You're visiting a flat to rent. Ask about it and agree on a day to move in.",
    }),
    status: completed ? "completed" : "ready",
    targetLanguage,
    title: t({
      description: "The title of an example practice call on a public page.",
      message: "Renting a flat",
    }),
    unit: null,
  };
}

/** An IELTS speaking task's result, with a band estimated for each of the exam's criteria. */
export async function getSpeakingTaskStory(): Promise<LanguageConversationView> {
  const t = await getExtracted("marketing");
  const call = await getCallStory({ completed: true });

  const tip = t({
    description:
      "A tip after an example IELTS speaking practice on a public page, about the learner's spoken English.",
    message: "Link your ideas with “because” and “so” to give longer answers.",
  });

  return {
    ...call,
    character: {
      name: "Daniel",
      place: "IELTS",
      role: t({
        description:
          "The role of a character in an example speaking exam practice on a public page.",
        message: "Examiner",
      }),
    },
    exam: "ielts",
    hints: [],
    kind: "speakingMock",
    objectives: [],
    openingLine: "Let's talk about where you like to spend your free time.",
    result: {
      brainPower: 40,
      feedback: {
        criteria: [
          {
            bandHigh: 7,
            bandLow: 6.5,
            criterion: "fluencyCoherence",
            evidence: IELTS_TURNS.evidence,
            tip,
          },
          {
            bandHigh: 6.5,
            bandLow: 6,
            criterion: "lexicalResource",
            evidence: IELTS_TURNS.evidence,
            tip,
          },
          { bandHigh: 6.5, bandLow: 6, criterion: "grammar", evidence: IELTS_TURNS.evidence, tip },
          {
            bandHigh: 7,
            bandLow: 6.5,
            criterion: "pronunciation",
            evidence: IELTS_TURNS.evidence,
            tip,
          },
        ],
        exam: "ielts",
        focus: "lexicalResource",
        kind: "speakingMock",
        overall: { bandHigh: 7, bandLow: 6.5 },
      },
      passed: true,
      spokenSeconds: 160,
      stars: 2,
    },
    situation: t({
      description: "The situation of an example speaking exam practice on a public page.",
      message: "Part 1 of the IELTS speaking test: short questions about you and your daily life.",
    }),
    targetLanguage: "en",
    title: t({
      description: "The title of an example speaking exam practice on a public page.",
      message: "IELTS speaking, part 1",
    }),
  };
}
