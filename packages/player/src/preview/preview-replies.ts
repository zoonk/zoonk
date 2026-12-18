import { type PlayableLanguageStep } from "@zoonk/core/lesson-player/playable-lesson";
import {
  serializeExerciseSteps,
  withTileWords,
} from "@zoonk/core/player/contracts/prepare-lesson-data";
import { type PreviewEntry, entry } from "./preview-entry";

type ReplyLine = {
  romanization?: string;
  speaker: "them" | "you";
  text: string;
  translation: string;
};

type ReplyTurn = {
  cue: string;
  distractors: string[];
  explanation: string;
  /** Other replies the bank builds that a speaker would also say, as a lesson's reviewed answers are. */
  otherAnswers?: string[];
  /** Each tile's word and its reading, for a script read by its sounds. */
  readings?: [word: string, reading: string][];
  romanization?: string;
  sentence: string;
  them: Omit<ReplyLine, "speaker">;
  translation: string;
};

export type ReplyConversation = {
  language: string;
  partner: string;
  targetLanguage: string;
  turns: ReplyTurn[];
};

function threadBefore(conversation: ReplyConversation, index: number): ReplyLine[] {
  return conversation.turns.slice(0, index + 1).flatMap((turn, position) => {
    const them: ReplyLine = { ...turn.them, speaker: "them" };

    return position === index
      ? [them]
      : [
          them,
          {
            ...(turn.romanization && { romanization: turn.romanization }),
            speaker: "you",
            text: turn.sentence,
            translation: turn.translation,
          },
        ];
  });
}

export function replyTurn({
  conversation,
  id,
  index,
}: {
  conversation: ReplyConversation;
  id: string;
  index: number;
}): PlayableLanguageStep {
  const turn = conversation.turns[index];

  if (!turn) {
    throw new Error(`The conversation has no turn ${String(index)}`);
  }

  const languages = {
    language: conversation.language,
    targetLanguage: conversation.targetLanguage,
  };

  const sentence = {
    audioUrl: null,
    distractors: turn.distractors,
    explanation: turn.explanation,
    id: `${id}-sentence`,
    ordersPending: false,
    otherSentenceOrders: turn.otherAnswers ?? [],
    otherTranslationOrders: [],
    romanization: turn.romanization ?? null,
    sentence: turn.sentence,
    translation: turn.translation,
    translationDistractors: [],
  };

  const words = (turn.readings ?? []).map(([word, romanization], position) => ({
    audioUrl: null,
    distractors: [],
    id: `${id}-word-${String(position)}`,
    pronunciation: null,
    romanization,
    translation: "",
    word,
  }));

  const [exercise] = serializeExerciseSteps({
    languages,
    resources: {
      distractorWords: [],
      lessonSentences: [sentence],
      lessonWords: [],
      sentenceWords: words,
    },
    steps: [
      {
        content: {
          cue: turn.cue,
          partner: conversation.partner,
          thread: threadBefore(conversation, index),
        },
        id,
        kind: "reply",
        position: index,
        sentence,
        word: null,
      },
    ],
  });

  if (!exercise) {
    throw new Error("The reply didn't serialize");
  }

  return {
    exercise: withTileWords({ exercise, lesson: languages }),
    id,
    kind: "reply",
    position: index,
    skillId: null,
    wordHints: null,
  };
}

/** A Brazilian learner of English asks about a flat to rent, in three turns. */
const FLAT_CONVERSATION: ReplyConversation = {
  language: "pt",
  partner: "Corretor",
  targetLanguage: "en",
  turns: [
    {
      cue: "Diga que sim e que viu o anúncio na internet.",
      distractors: ["see", "him"],
      explanation: "Saw é o passado de see; online vem no fim, como na internet.",
      sentence: "Yes, I saw it online.",
      them: {
        text: "Hi! Are you here about the flat?",
        translation: "Oi! Você veio pelo apartamento?",
      },
      translation: "Sim, eu vi na internet.",
    },
    {
      cue: "Pergunte se fica perto da estação.",
      distractors: ["far", "are"],
      explanation: "Em perguntas com is, o verbo vem antes de it.",
      otherAnswers: ["Near the station?", "Is the station near?"],
      sentence: "Is it near the station?",
      them: {
        text: "Great. It has two bedrooms and a small garden.",
        translation: "Ótimo. Tem dois quartos e um jardim pequeno.",
      },
      translation: "Fica perto da estação?",
    },
    {
      cue: "Pergunte quanto é o aluguel.",
      distractors: ["many", "are"],
      explanation: "How much vem antes do verbo, como quanto em português.",
      otherAnswers: ["How much is rent?"],
      sentence: "How much is the rent?",
      them: {
        text: "Five minutes on foot. Any other questions?",
        translation: "Cinco minutos a pé. Mais alguma pergunta?",
      },
      translation: "Quanto é o aluguel?",
    },
  ],
};

/** An English speaker orders a coffee in Kyoto: Japanese is read by its sounds and has no spaces. */
const COFFEE_CONVERSATION: ReplyConversation = {
  language: "en",
  partner: "Barista",
  targetLanguage: "ja",
  turns: [
    {
      cue: "Ask for a coffee and say please.",
      distractors: ["が", "です"],
      explanation: "を marks the coffee as what you want, and ください asks politely.",
      otherAnswers: ["コーヒーください。"],
      readings: [
        ["コーヒー", "kōhī"],
        ["を", "o"],
        ["ください。", "kudasai"],
      ],
      romanization: "Kōhī o kudasai.",
      sentence: "コーヒーをください。",
      them: {
        romanization: "Gochūmon wa?",
        text: "ご注文は？",
        translation: "What would you like?",
      },
      translation: "A coffee, please.",
    },
  ],
};

/** An English speaker buys bread in Amman: Arabic reads right to left inside a left-to-right app. */
const BAKERY_CONVERSATION: ReplyConversation = {
  language: "en",
  partner: "Baker",
  targetLanguage: "ar",
  turns: [
    {
      cue: "Ask for bread and say please.",
      distractors: ["ماء", "شكرا"],
      explanation: "من فضلك, please, is what makes the request polite.",
      otherAnswers: ["من فضلك، خبز."],
      sentence: "خبز من فضلك.",
      them: { text: "صباح الخير! ماذا تريد؟", translation: "Good morning! What would you like?" },
      translation: "Bread, please.",
    },
  ],
};

function flatReply({ id, turn }: { id: string; turn: number }): PlayableLanguageStep {
  return replyTurn({ conversation: FLAT_CONVERSATION, id, index: turn });
}

/** Every turn of the flat conversation, for walking from one turn to the next. */
function flatReplies(id: string): PlayableLanguageStep[] {
  return FLAT_CONVERSATION.turns.map((_, index) =>
    replyTurn({ conversation: FLAT_CONVERSATION, id: `${id}-${String(index)}`, index }),
  );
}

function coffeeReply(id: string): PlayableLanguageStep {
  return replyTurn({ conversation: COFFEE_CONVERSATION, id, index: 0 });
}

function bakeryReply(id: string): PlayableLanguageStep {
  return replyTurn({ conversation: BAKERY_CONVERSATION, id, index: 0 });
}

export const replyEntries: PreviewEntry[] = [
  entry({
    group: "Language",
    id: "language-reply",
    label: "reply: first turn",
    lesson: { language: "pt", targetLanguage: "en" },
    screen: (id) => flatReply({ id, turn: 0 }),
  }),
  entry({
    group: "Language",
    id: "language-reply-later",
    label: "reply: last turn",
    lesson: { language: "pt", targetLanguage: "en" },
    screen: (id) => flatReply({ id, turn: 2 }),
  }),
  entry({
    group: "Language",
    id: "language-reply-conversation",
    label: "reply: every turn",
    lesson: { language: "pt", targetLanguage: "en" },
    next: (id) => flatReplies(id).slice(1),
    screen: (id) => flatReply({ id, turn: 0 }),
  }),
  entry({
    group: "Language",
    id: "language-reply-japanese",
    label: "reply: Japanese",
    lesson: { language: "en", targetLanguage: "ja" },
    screen: coffeeReply,
  }),
  entry({
    group: "Language",
    id: "language-reply-arabic",
    label: "reply: Arabic",
    lesson: { language: "en", targetLanguage: "ar" },
    screen: bakeryReply,
  }),
];
