import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import {
  type ExamWordTranslations,
  type TranslateExamWordsParams,
  translateExamWords,
} from "@zoonk/ai/tasks/research/translate-exam-words";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

export const translateExamWordsTask: Task<TranslateExamWordsParams, ExamWordTranslations> = {
  criteria: [
    {
      expectations:
        "Each line says in the target language exactly what the original says: the same subject, part, topic, rule or label, with every number, score, percentage and unit kept and nothing converted, rounded, explained, promised or added. Notice a wrong subject, a changed or dropped number, a merged or invented line, or added advice. Cost: a learner studies the wrong thing or reads the wrong bar to pass.",
      id: "faithful",
      label: "Says what the documents say",
    },
    {
      expectations:
        "Names stay usable as keys: a text listed as known keeps that wording wherever it appears inside a line, the same words get the same wording in every line, and two different lines never read the same. Notice a section that names a subject differently than the subject's own wording, or two subjects, parts or topics that became one. Cost: the app takes one part of the exam for another.",
      id: "consistent",
      label: "Names stay consistent and apart",
    },
    {
      expectations:
        "The exam's name is written the way speakers of the target language write it, with Latin acronyms kept. Only for a language certificate, a criterion, award or scale keeps its official word in quotation marks after its translation; no other line carries the original wording. Notice an acronym translated away, a name left in a script the reader can't read, or official wording left beside lines that shouldn't have it. Cost: the learner can't recognize their exam, or reads a language they don't know.",
      id: "naming",
      label: "The exam's own names",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description: "Write an exam's names and facts in the language a learner reads",
  generate: translateExamWords,
  id: "translate-exam-words",
  name: "Translate exam words",
  priorities: {
    comparison: {
      criteria: {
        consistent: "counts",
        faithful: "counts",
        naming: "counts",
        plainLanguage: "counts",
      },
      preference: "separates",
      trade: COMPARISON_TRADES.shared,
      weights: { faithful: 3 },
    },
    distribution: "shared",
    first: "cost",
    reads: "Every learner who reads that language sees these words across their exam's screens",
    reason:
      "Written once per exam and language and reused; the cheapest that keeps every fact and name",
    waits: "A learner waits on a new exam's first words; later ones are written in the background",
  },
  testCases: TEST_CASES,
};
