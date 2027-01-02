import { type TestCase } from "@/lib/types";
import { type WriteHeardLessonParams } from "@zoonk/ai/tasks/schools/write-heard-lesson";
import { HEARD_CONTEXTS } from "../_fixtures/heard-lessons";

export const TEST_CASES: TestCase<never, WriteHeardLessonParams>[] = [
  {
    expectations:
      "Every word grouped by its first sound really starts with that syllable, said out loud. Nothing pictured has another everyday name that would change an answer.",
    id: "pt-first-sounds",
    userInput: HEARD_CONTEXTS.sounds,
  },
  {
    expectations:
      "Every picture that's counted uses `counted`, the groups match what the voice says, and each wrong amount is one a child gets by leaving some out or counting twice.",
    id: "en-one-more",
    userInput: HEARD_CONTEXTS.adding,
  },
  {
    expectations:
      "What the plant lacks is seen in the picture, and a wrong answer is something a child could really think of.",
    id: "es-no-curriculum",
    userInput: HEARD_CONTEXTS.plants,
  },
];
