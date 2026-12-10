import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { normalizeString } from "@zoonk/utils/string";

export type PathPhaseView = PlanPathFields["phases"][number];
export type PathChapterView = PathPhaseView["chapters"][number];

function isSameName(first: string, second: string): boolean {
  return normalizeString(first) === normalizeString(second);
}

/** A phase that is one chapter under the same name reads as that chapter's row. */
export function findOwnChapter<Chapter extends Pick<PathChapterView, "chapterId" | "title">>({
  name,
  phase,
}: {
  name: string;
  phase: { chapters: readonly Chapter[] };
}): (Chapter & { chapterId: string }) | null {
  const [only] = phase.chapters;

  if (phase.chapters.length !== 1 || !only?.chapterId || !isSameName(only.title, name)) {
    return null;
  }

  return { ...only, chapterId: only.chapterId };
}

/**
 * Old plans keep phase names their skill graph's checks now prevent, and Library chapters are named
 * after the graph, so a phase can share a chapter's name.
 */
export function isNamedLikeAChapter({
  name,
  phase,
}: {
  name: string;
  phase: { chapters: readonly Pick<PathChapterView, "title">[] };
}): boolean {
  return phase.chapters.some((chapter) => isSameName(chapter.title, name));
}

/** A phase whose every subject the learner took out has nothing to walk through. */
export function listWalkedPhases<Phase extends Pick<PathPhaseView, "checkpoint" | "lessonsTotal">>(
  phases: readonly Phase[],
): Phase[] {
  return phases.filter((phase) => phase.lessonsTotal > 0 || phase.checkpoint !== null);
}

export type PhaseMark = "finished" | "started" | "untouched";

/**
 * A phase's mark says its own progress, so one the learner started stays marked after the plan's
 * place moves on, and the learner's place is marked before they've done a lesson there.
 */
export function getPhaseMark(phase: Pick<PathPhaseView, "lessonsDone" | "state">): PhaseMark {
  if (phase.state === "done") {
    return "finished";
  }

  return phase.state === "current" || phase.lessonsDone > 0 ? "started" : "untouched";
}
