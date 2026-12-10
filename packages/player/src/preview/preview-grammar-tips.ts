import {
  grammarTipText,
  toStoredGrammarTip,
} from "@zoonk/core/library/language/_utils/grammar-tip";
import { type PreviewEntry, entry } from "./preview-entry";
import { explanationStep } from "./preview-steps";

const GRAMMAR_TIP_BEFORE = {
  text: "Use the imperfect for an ongoing background: `Esperaba el Metrobús` means “I was waiting for the Metrobús.” Use the preterite for a completed event: `Empezó a llover` means “It started to rain.” English often uses “was” plus an -ing form for the background; in Spanish, the imperfect verb does that work.\n\n- `Esperaba el Metrobús`: I was waiting for the Metrobús\n- `Empezó a llover`: It started to rain",
  title: "Background and events in a story",
};

type WrittenTipStep = {
  marks?: string[];
  mistake?: string;
  romanization?: string;
  sentence: string;
  text: string;
  translation?: string;
};

function writtenTip({
  language,
  steps,
  title,
}: {
  language: string;
  steps: WrittenTipStep[];
  title: string;
}) {
  const tip = toStoredGrammarTip({
    language,
    tip: {
      steps: steps.map((step) => ({
        marks: step.marks ?? [],
        mistake: step.mistake ?? null,
        romanization: step.romanization ?? null,
        sentence: step.sentence,
        text: step.text,
        translation: step.translation ?? step.sentence,
      })),
      title,
    },
  });

  return { text: grammarTipText(tip), tip, title };
}

const GRAMMAR_TIPS = [
  {
    id: "pt-mistake",
    label: "grammar tip: Portuguese reader, a mistake",
    tip: writtenTip({
      language: "en",
      steps: [
        {
          marks: ["Could you"],
          sentence: "Could you repeat the question?",
          text: "Comece o pedido com “Could you”",
          translation: "Você poderia repetir a pergunta?",
        },
        {
          marks: ["speak"],
          sentence: "Could you speak more slowly?",
          text: "Depois, o verbo sem mudar nada",
          translation: "Você poderia falar mais devagar?",
        },
        {
          mistake: "Could you to help me?",
          sentence: "Could you help me?",
          text: "Não coloque “to” antes do verbo",
          translation: "Você poderia me ajudar?",
        },
      ],
      title: "Pedir algo com educação",
    }),
  },
  {
    id: "one-step",
    label: "grammar tip: one step, a two-letter mark",
    tip: writtenTip({
      language: "en",
      steps: [
        {
          marks: ["Is"],
          sentence: "Is the station far?",
          text: "Comece a pergunta com “Is”",
          translation: "A estação é longe?",
        },
      ],
      title: "Perguntar com sim ou não",
    }),
  },
  {
    id: "es",
    label: "grammar tip: Spanish",
    tip: writtenTip({
      language: "es",
      steps: [
        {
          marks: ["Esperaba"],
          sentence: "Esperaba el Metrobús",
          text: "For a scene in progress, the imperfect",
          translation: "I was waiting for the Metrobús",
        },
        {
          marks: ["Empezó"],
          sentence: "Empezó a llover",
          text: "For what happened, the preterite",
          translation: "It started to rain",
        },
      ],
      title: "Background and events in a story",
    }),
  },
  {
    id: "zh",
    label: "grammar tip: Chinese",
    tip: writtenTip({
      language: "zh",
      steps: [
        {
          marks: ["了"],
          romanization: "Wǒ chī le fàn",
          sentence: "我吃了饭",
          text: "Put 了 right after the verb",
          translation: "I ate",
        },
        {
          mistake: "我不吃了饭",
          romanization: "Wǒ méi chī fàn",
          sentence: "我没吃饭",
          text: "To say you didn't, use 没, without 了",
          translation: "I didn't eat",
        },
        {
          marks: ["了吗"],
          romanization: "Nǐ chīfàn le ma?",
          sentence: "你吃饭了吗？",
          text: "Ask with 了吗 at the end",
          translation: "Have you eaten?",
        },
      ],
      title: "Saying something is done with 了",
    }),
  },
  {
    id: "he",
    label: "grammar tip: Hebrew",
    tip: writtenTip({
      language: "he",
      steps: [
        {
          marks: ["גר"],
          romanization: "Ani gar be-Tel Aviv",
          sentence: "אני גר בתל אביב",
          text: "Use “גר” for a man",
          translation: "I live in Tel Aviv",
        },
        {
          marks: ["גרה"],
          romanization: "Ani gara be-Haifa",
          sentence: "אני גרה בחיפה",
          text: "Use “גרה” for a woman",
          translation: "I live in Haifa",
        },
      ],
      title: "Saying where you live",
    }),
  },
  {
    id: "same-language",
    label: "grammar tip: same language, no translations",
    tip: writtenTip({
      language: "en",
      steps: [
        {
          marks: ["Could you"],
          sentence: "Could you repeat the question?",
          text: "Start the request with “Could you”",
        },
        {
          marks: ["speak"],
          sentence: "Could you speak more slowly?",
          text: "Then the verb, unchanged",
        },
        {
          mistake: "Could you to help me?",
          sentence: "Could you help me?",
          text: "Don't put “to” before the verb",
        },
      ],
      title: "Asking politely",
    }),
  },
  {
    id: "de",
    label: "grammar tip: German, two marks",
    tip: writtenTip({
      language: "de",
      steps: [
        {
          marks: ["rufe", "an"],
          sentence: "Ich rufe dich morgen an",
          text: "Não esqueça a partícula no fim",
          translation: "Eu te ligo amanhã",
        },
        {
          marks: ["anrufst"],
          sentence: "Ich weiß, dass du mich morgen anrufst",
          text: "No fim da frase, o verbo fica junto",
          translation: "Eu sei que você vai me ligar amanhã",
        },
      ],
      title: "Verbos com partícula",
    }),
  },
  {
    id: "de-mistake",
    label: "grammar tip: German, a word-order mistake",
    tip: writtenTip({
      language: "de",
      steps: [
        {
          marks: ["rufe", "an"],
          sentence: "Ich rufe dich morgen an",
          text: "O verbo vem em segundo, a partícula no fim",
          translation: "Eu te ligo amanhã",
        },
        {
          mistake: "Ich anrufe dich morgen",
          sentence: "Ich rufe dich morgen an",
          text: "Não deixe a partícula colada no verbo",
          translation: "Eu te ligo amanhã",
        },
      ],
      title: "Verbos com partícula",
    }),
  },
];

export const grammarTipEntries: PreviewEntry[] = [
  entry({
    group: "Language",
    id: "language-grammar-tip-before",
    label: "grammar tip: before rewrite",
    screen: (id) => explanationStep(GRAMMAR_TIP_BEFORE, { id }),
  }),
  ...GRAMMAR_TIPS.map((tip) =>
    entry({
      group: "Language",
      id: `language-grammar-tip-${tip.id}`,
      label: tip.label,
      screen: (id) => explanationStep(tip.tip, { id }),
    }),
  ),
];
