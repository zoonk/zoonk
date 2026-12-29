import "server-only";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { loadDoneUnitIds } from "../../language/units/can-do-events";
import { readReadingScripts } from "../../learner/facts/reading-scripts";
import {
  type AlphabetIntro,
  loadAlphabetIntro,
} from "../../library/language/alphabet/alphabet-intro";
import { loadLanguageGoalContext } from "./_utils/language-goal-context";
import { type LanguageViewGoal, resolveLanguageViewGoal } from "./_utils/language-view-goal";
import { type LanguageUnitsView } from "./language-view-contract";

export type LanguageUnitsViewResult =
  | { status: "noGoal" | "notFound" | "notLanguage" | "unauthorized" }
  | { status: "ready"; units: LanguageUnitsView };

async function loadLanguageAlphabet({ goal, userId }: LanguageViewGoal) {
  return loadAlphabetIntro({ goal, scripts: await readReadingScripts(userId), userId });
}

/** All stages links to the alphabet without reading the language units. */
export async function getLanguageAlphabet(): Promise<AlphabetIntro | null> {
  "use cache: private";

  const loaded = await resolveLanguageViewGoal();

  if (loaded.status !== "ready") {
    return null;
  }

  const { goal, userId } = loaded.context;
  const alphabet = await loadLanguageAlphabet(loaded.context);

  return inLearnerScript(alphabet, { language: goal.targetLanguage, userId });
}

/** Requires an owned language goal; units follow teaching order and non-Latin alphabet practice comes first. */
export async function getLanguageUnitsView(
  input: { goalId?: string } = {},
): Promise<LanguageUnitsViewResult> {
  "use cache: private";

  const loaded = await loadLanguageGoalContext(input.goalId);

  if (loaded.status !== "ready") {
    return loaded;
  }

  const { goal, units, userId } = loaded.context;

  const [doneIds, alphabet] = await Promise.all([
    loadDoneUnitIds({ units, userId }),
    loadLanguageAlphabet(loaded.context),
  ]);

  const result: LanguageUnitsViewResult = {
    status: "ready",
    units: {
      alphabet,
      goalId: goal.id,
      units: units.map((unit) => ({
        chapterId: unit.chapterId,
        done: doneIds.has(unit.chapterId),
        lessonsDone: unit.lessons.filter((lesson) => lesson.done).length,
        lessonsTotal: unit.lessons.length,
        position: unit.position,
        title: unit.title,
      })),
    },
  };

  return inLearnerScript(result, { language: goal.targetLanguage, userId });
}
