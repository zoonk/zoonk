import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getBaseLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { getStoredScript } from "@zoonk/utils/reading-script";
import {
  type ReadingScripts,
  loadReadingScripts,
  readsStoredScript,
} from "../../../language/reading-script/_utils/reader-script";
import { hasFinishedLesson } from "../../../lesson-player/_utils/lesson-runs";
import { getAlphabetIdentityKey } from "./alphabet-identity";

const READS_SCRIPT_SCORE = 1;

export const ALPHABET_INTRO_DETAIL = "alphabetIntro";

type IntroGoal = Pick<Goal, "details" | "kind" | "language" | "targetLanguage">;

export type AlphabetIntro = {
  canDo: string | null;
  lessonId: string;
  minutes: number;
  pending: boolean;
  title: string;
};

function isSkipped(details: Goal["details"]): boolean {
  return isJsonObject(details) && details[ALPHABET_INTRO_DETAIL] === "skipped";
}

/**
 * Whether the learner reads the language in a script other than Latin, whose letters its alphabet
 * lesson teaches: a learner reading Serbian in Latin has no Cyrillic to learn.
 */
export function readsNonLatinScript({
  language,
  scripts,
}: {
  language: string;
  scripts: ReadingScripts;
}): boolean {
  return usesNonLatinScript(language) && readsStoredScript({ language, scripts });
}

/**
 * A reading score says the learner reads the script, unless they ever chose a script for a
 * language read in two: their score may have been earned reading the other one.
 */
async function readsScript({
  language,
  scripts,
  userId,
}: {
  language: string;
  scripts: ReadingScripts;
  userId: string;
}) {
  if (getStoredScript(language) && scripts[getBaseLanguage(language)]) {
    return false;
  }

  const reading = await prisma.languageSkillLevel.findUnique({
    select: { score: true },
    where: { userLanguageSkill: { language, skill: "reading", userId } },
  });

  return (reading?.score ?? 0) >= READS_SCRIPT_SCORE;
}

/** GET paths pass the learner's `scripts` from their cached fact; writes read them fresh. */
export async function loadAlphabetIntro({
  goal,
  scripts: knownScripts,
  userId,
}: {
  goal: IntroGoal;
  scripts?: ReadingScripts;
  userId: string;
}): Promise<AlphabetIntro | null> {
  const target = goal.targetLanguage;

  if (goal.kind !== "language" || !target || !usesNonLatinScript(target)) {
    return null;
  }

  const scripts = knownScripts ?? (await loadReadingScripts(userId));

  if (!readsNonLatinScript({ language: target, scripts })) {
    return null;
  }

  const lesson = await prisma.lesson.findUnique({
    select: { canDo: true, contentStatus: true, estimatedMinutes: true, id: true, title: true },
    where: {
      languageIdentity: { identityKey: getAlphabetIdentityKey(target), language: goal.language },
    },
  });

  if (!lesson || lesson.contentStatus !== "completed") {
    return null;
  }

  const [finished, reads] = await Promise.all([
    hasFinishedLesson({ lessonId: lesson.id, userId }),
    readsScript({ language: target, scripts, userId }),
  ]);

  return {
    canDo: lesson.canDo,
    lessonId: lesson.id,
    minutes: lesson.estimatedMinutes,
    pending: !finished && !reads && !isSkipped(goal.details),
    title: lesson.title,
  };
}
