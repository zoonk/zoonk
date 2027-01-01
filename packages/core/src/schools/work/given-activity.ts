import "server-only";
import { readPracticeSkill, readTestSkill } from "../../library/items/practice-bank";
import { readCurrentLessonVersion } from "../../library/lessons/lesson-versions";
import { isSharedLesson } from "../../library/lessons/read-lesson-stage";
import { type SchoolsDb } from "../access/in-schools";
import { mayUseLesson } from "../library/own-lessons";
import { FIRST_VERSION } from "./assignment-content";
import { toLessonContent } from "./given-lesson";
import { loadToPlay } from "./load-to-play";
import { makeVersion } from "./make-version";
import { isOldEnough } from "./old-enough";
import { copyBankQuestions } from "./practice-questions";

/** `isShared` is false for one somebody keeps to themselves, which only its own school may give. */
export async function loadLessonToGive(lessonId: string) {
  const [isShared, version] = await Promise.all([
    isSharedLesson(lessonId),
    readCurrentLessonVersion(lessonId),
  ]);

  const loaded = version ? await loadToPlay({ lessonId, version }) : null;
  return loaded && version ? { isShared, kind: "lesson" as const, ...loaded, version } : null;
}

type Practice = { itemIds: readonly string[]; skillId: string };

/** The questions a teacher was shown, on a skill and what comes right before it. */
export async function loadPracticeToGive({ itemIds, skillId }: Practice) {
  const [skill, copied] = await Promise.all([
    readPracticeSkill(skillId),
    copyBankQuestions(itemIds),
  ]);

  const askable = new Set(skill?.candidates.map(({ id }) => id));
  const isAsked = itemIds.every((id) => askable.has(id)) && copied.length > 0;
  return skill && isAsked ? { copied, kind: "practice" as const, title: skill.name } : null;
}

/** The same for a path, where every question is on the skill itself and all of them have to be there. */
export async function loadSkillPractice({ itemIds, skillId }: Practice) {
  const [skill, copied] = await Promise.all([readTestSkill(skillId), copyBankQuestions(itemIds)]);

  const isWhole =
    new Set(itemIds).size === copied.length &&
    copied.every(({ question }) => question.skillId === skillId);

  return skill && isWhole ? { copied, kind: "practice" as const, title: skill.name } : null;
}

export type LoadedActivity = NonNullable<
  Awaited<ReturnType<typeof loadLessonToGive | typeof loadPracticeToGive>>
>;

/** Whether someone this old may have it. */
export function suitsAge(loaded: LoadedActivity, age: number | null): boolean {
  const stages =
    loaded.kind === "lesson" ? [loaded.stage] : loaded.copied.map(({ stage }) => stage);

  return age !== null && stages.every((stage) => isOldEnough({ age, stage }));
}

/** Whether this school has it to give: a lesson another keeps to itself isn't there. */
export async function isTheirsToGive({
  db,
  loaded,
}: {
  db: SchoolsDb;
  loaded: LoadedActivity;
}): Promise<boolean> {
  return (
    loaded.kind !== "lesson" ||
    mayUseLesson({ db, isShared: loaded.isShared, lessonId: loaded.lesson.id })
  );
}

/** What's saved: a copy of the questions, so nothing written later moves what was given. */
export function toSavedActivity({ id, loaded }: { id: string; loaded: LoadedActivity }) {
  if (loaded.kind === "lesson") {
    return {
      content: toLessonContent(loaded.lesson),
      lessonId: loaded.lesson.id,
      lessonVersion: loaded.version,
      title: null,
    };
  }

  const questions = loaded.copied.map(({ question }) => question);
  const version = makeVersion({ assignmentId: id, letter: FIRST_VERSION, questions });

  return { content: { questions, versions: { [FIRST_VERSION]: version } }, title: loaded.title };
}
