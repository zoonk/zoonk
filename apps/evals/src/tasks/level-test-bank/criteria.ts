import { type Criterion } from "@/lib/types";

export const LEVEL_TEST_BANK_CRITERIA: Criterion[] = [
  {
    expectations: `Judge what it takes to answer, even when the passage sounds advanced. A1 retrieves one stated fact, A2 combines facts or orders events, B1 asks for a main point, reason or stated opinion. B2 requires an implied attitude, purpose or argument, C1 a nuanced inference from tone or phrasing, C2 a fine shade of meaning, allusion, argumentative move or unstated assumption. Show which clues are needed. Restating two explicit sides of a mixed view cannot earn C1. Mark clearly misplaced questions, indistinguishable neighboring levels and shortcuts as major. Check whether formatting, outside knowledge or cognates uniquely reveal the key without comprehension. A shared word alone proves nothing when competing options match too.`,
    id: "calibration",
    label: "Levels calibrated and increasing",
  },
  {
    expectations: `Solve each item before trusting its answerIndex. Identify every option fully supported under the question as asked. A true detail need not answer a main-point question but can answer a broad question about what the writer suggests. Preserve physical meaning across variants: US first floor is Brazilian térreo unless the building states another convention. Check dates, times, units and prices, including any extra amount or currency. Local separators can change without changing value. Mark a wrong key, multiple defensible answers or no correct option as major, citing the evidence and option indexes. Merely weak distractors are minor.`,
    id: "answers",
    label: "One clearly right answer",
  },
  {
    expectations: `Check each passage in the target language and every question and option in the learner's language, including script and regional usage (such as US English, Brazilian Portuguese and Mexican Spanish). Mark a wrong-language field, untranslated common noun or meaning-changing variant error as major. Distinguish personal and place names, established loanwords and currency symbols. Reading should sound written and listening spoken. Vary situations and avoid brands, real people and stereotypes.`,
    id: "language",
    label: "Languages and variety",
  },
];
