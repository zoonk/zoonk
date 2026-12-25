import { blueprintStructure } from "../../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { FOREIGN, LANGUAGES } from "./choice-blueprint";

const AREA_QUESTIONS = 45;
const LANGUAGE_QUESTIONS = 5;

export const citation = { passage: "…", sourceId: "notice" };

export function subject(name: string, questions: number | null, extra: object = {}) {
  return { citation, name, questions, topics: [], weight: null, ...extra };
}

export const enem: ExamStructure = blueprintStructure({
  formats: [{ citation, description: "Cinco alternativas", kind: "multipleChoice", options: 5 }],
  subjects: [
    subject(LANGUAGES, AREA_QUESTIONS),
    subject("Língua Inglesa", LANGUAGE_QUESTIONS, {
      choiceGroup: FOREIGN,
      partOf: LANGUAGES,
      shortName: "Inglês",
    }),
    subject("Língua Espanhola", LANGUAGE_QUESTIONS, { choiceGroup: FOREIGN, partOf: LANGUAGES }),
    subject("Matemática e suas Tecnologias", AREA_QUESTIONS),
  ],
});
