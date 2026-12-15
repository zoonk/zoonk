import { type Task } from "@/lib/types";
import { type WordIpa, writeWordIpa } from "@zoonk/ai/tasks/language/word-ipa";
import { scoreWordIpa } from "./scorer";
import { TEST_CASES, type WordIpaExpected } from "./test-cases";

export const wordIpaTask: Task<Parameters<typeof writeWordIpa>[0], WordIpa, WordIpaExpected> = {
  description:
    "Write how a word sounds in its language in IPA, and how English reads the same spelling when it's also an English word or name, so a voice reading the word alone says it right",
  generate: writeWordIpa,
  id: "word-ipa",
  name: "Word IPA",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A voice model reads by it, and a check compares against it",
    reason: "A wrong IPA makes the voice and its check agree on a wrong word",
    waits: "The voice workflow needs the pronunciation before it can record and check the clip",
  },
  score: scoreWordIpa,
  skippedLanguages: {
    en: "language audio writes IPA only for words of other languages, which a voice could read the English way",
  },
  testCases: TEST_CASES,
};
