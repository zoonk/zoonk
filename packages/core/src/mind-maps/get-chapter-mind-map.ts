import "server-only";
import { type Goal } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { readSavedMindMaps } from "../learner/facts/saved-mind-maps";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { resolveViewGoal } from "../view-models/_utils/resolve-view-goal";
import { loadChapterNumbering } from "../view-models/syllabus/_utils/chapter-numbers";
import { loadMindMapChapters } from "./_utils/load-mind-map-chapters";
import { toChapterMindMapView } from "./_utils/mind-map-view";
import { toSavedKey, toSavedKeys } from "./_utils/saved-mind-map-views";
import { type ChapterMindMapView } from "./mind-map-contract";

export type ChapterMindMapResult =
  | { mindMap: ChapterMindMapView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

/** Defaults to the active goal; returns notFound for chapters outside its mind map scope. */
export async function getChapterMindMap({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId?: string;
}): Promise<ChapterMindMapResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  return resolved.status === "ready"
    ? readChapterMindMap({ chapterId, goal: resolved.goal })
    : resolved;
}

/**
 * Uncached, for the apps that read it again as soon as a run's status changes: development keeps a
 * private read and answers the next request with it.
 */
export async function findChapterMindMap({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId: string;
}): Promise<ChapterMindMapResult> {
  const owned = await getOwnedGoal(goalId);
  return owned.status === "ready" ? readChapterMindMap({ chapterId, goal: owned.goal }) : owned;
}

async function readChapterMindMap({
  chapterId,
  goal,
}: {
  chapterId: string;
  goal: Goal;
}): Promise<ChapterMindMapResult> {
  if (!isUuid(chapterId)) {
    return { status: "notFound" };
  }

  const [[facts], numbering, savedRows] = await Promise.all([
    loadMindMapChapters({ chapterIds: [chapterId], goal, runs: "read" }),
    loadChapterNumbering(goal),
    readSavedMindMaps(goal.userId, goal.organizationId),
  ]);

  if (!facts) {
    return { status: "notFound" };
  }

  const { position } = numbering({ chapterId, planPosition: facts.position });

  const saved = toSavedKeys(savedRows).has(toSavedKey({ kind: "chapter", targetId: chapterId }));

  return {
    mindMap: await inLearnerScript(toChapterMindMapView({ facts, position, saved }), {
      language: getGoalContentLanguage(goal),
      userId: goal.userId,
    }),
    status: "ready",
  };
}
