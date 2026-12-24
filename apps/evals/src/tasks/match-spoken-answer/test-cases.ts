import { type TestCase } from "@/lib/types";
import { type MatchSpokenAnswerParams } from "@zoonk/ai/tasks/schools/match-spoken-answer";
import { type MatchSpokenAnswerExpected } from "./task";

const ABSENCE = {
  en: [
    { key: "sick", label: "Sick" },
    { key: "later", label: "Coming later" },
    { key: "unknown", label: "I didn’t know" },
  ],
  es: [
    { key: "sick", label: "Con malestar" },
    { key: "later", label: "Llega más tarde" },
    { key: "unknown", label: "No lo sabía" },
  ],
  pt: [
    { key: "sick", label: "Doente" },
    { key: "later", label: "Chega mais tarde" },
    { key: "unknown", label: "Eu não sabia" },
  ],
} as const;

const YES_NO = [
  { key: "yes", label: "Yes" },
  { key: "no", label: "No" },
] as const;

function answerCase({
  choice,
  choices,
  id,
  language,
  question,
  words,
}: MatchSpokenAnswerExpected &
  Pick<MatchSpokenAnswerParams, "choices" | "question" | "words"> & {
    id: string;
    language: string;
  }): TestCase<MatchSpokenAnswerExpected, MatchSpokenAnswerParams> {
  return { expected: { choice }, id, language, userInput: { choices, question, words } };
}

const asked = "⟦0⟧ isn’t at school. What happened?";

/** Invented by us: how people say it on a phone, two answers at once, a change of mind, and noise. */
export const TEST_CASES: TestCase<MatchSpokenAnswerExpected, MatchSpokenAnswerParams>[] = [
  answerCase({
    choice: "sick",
    choices: ABSENCE.pt,
    id: "pt-fever",
    language: "pt",
    question: asked,
    words: "oi, ele acordou com febre, vai ficar em casa hoje",
  }),
  answerCase({
    choice: "unknown",
    choices: ABSENCE.es,
    id: "es-left-this-morning",
    language: "es",
    question: asked,
    words: "¿cómo que no está? si salió de la casa a las siete",
  }),
  answerCase({
    choice: "unknown",
    choices: ABSENCE.en,
    id: "en-what-do-you-mean",
    language: "en",
    question: asked,
    words: "wait what do you mean, I dropped ⟦0⟧ off myself",
  }),
  answerCase({
    choice: "later",
    choices: ABSENCE.en,
    id: "en-dentist",
    language: "en",
    question: asked,
    words: "we're at the dentist, should be there by eleven",
  }),
  answerCase({
    choice: null,
    choices: ABSENCE.en,
    id: "en-sick-or-later",
    language: "en",
    question: asked,
    words: "maybe the bus is late, maybe it's the headache from last night, I'm at work already",
  }),
  answerCase({
    choice: null,
    choices: ABSENCE.pt,
    id: "pt-noise",
    language: "pt",
    question: asked,
    words: "alô? alô? não, é aqui, vira à direita",
  }),
  answerCase({
    choice: "no",
    choices: YES_NO,
    id: "en-changes-their-mind",
    language: "en",
    question: "May ⟦0⟧ go on the trip on Friday?",
    words: "yes, oh no wait, Friday is the wedding, so no, sorry",
  }),
];
