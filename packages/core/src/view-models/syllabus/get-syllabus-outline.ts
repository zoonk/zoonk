import "server-only";
import { cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { buildSyllabus } from "./_utils/build-syllabus";
import { loadOwnSyllabusInput } from "./_utils/read-syllabus-input";
import { hasSubjectPages } from "./subject-pages";
import { type SyllabusSubject, type SyllabusView } from "./syllabus-contract";

export type SyllabusOutline = {
  lessons: SyllabusView["lessons"];
  /** The subjects with a page of their own, in syllabus order. */
  subjects: Pick<SyllabusSubject, "key" | "name" | "shortName">[];
};

/** The open goal's subjects by name, without the topics `getPathSyllabusView` lists. Null without a plan. */
export async function getSyllabusOutline(): Promise<SyllabusOutline | null> {
  "use cache: private";

  const resolved = await resolveViewGoal();

  if (resolved.status !== "ready") {
    return null;
  }

  const { goal } = resolved;

  if (goal.examBlueprintId) {
    cacheTag(getExamBlueprintCacheTag(goal.examBlueprintId));
  }

  const input = await loadOwnSyllabusInput(goal.userId, goal.id);

  if (!input) {
    return null;
  }

  const syllabus = buildSyllabus(input);
  const listed = hasSubjectPages({ goalKind: goal.kind, syllabus }) ? syllabus.subjects : [];

  return inLearnerScript(
    {
      lessons: syllabus.lessons,
      subjects: listed.map(({ key, name, shortName }) => ({ key, name, shortName })),
    },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );
}
