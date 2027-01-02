import "server-only";
import { type Goal } from "@zoonk/db";
import { readEntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { readGuestSpentMicros } from "../entitlements/_utils/guest-spend-budget";
import { readUsageLedger } from "../entitlements/bundle-claims";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readSavedMindMaps } from "../learner/facts/saved-mind-maps";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { resolveViewGoal } from "../view-models/_utils/resolve-view-goal";
import { loadChapterNumbering } from "../view-models/syllabus/_utils/chapter-numbers";
import { chapterMapClaims, offerChapterMaps, sortBulkChapters } from "./_utils/bulk-chapters";
import { loadMindMapChapters } from "./_utils/load-mind-map-chapters";
import { toChapterMindMapView } from "./_utils/mind-map-view";
import { toSavedKey, toSavedKeys, toSavedMindMaps } from "./_utils/saved-mind-map-views";
import {
  type ScopeLessonMap,
  listFirstLessonPlacements,
  loadScopeLessonMaps,
} from "./_utils/scope-lesson-maps";
import { sortBySyllabus } from "./_utils/syllabus-order";
import {
  type GoalMindMapView,
  type GoalMindMapsView,
  type LessonMapGroup,
} from "./mind-map-contract";

export type GoalMindMapsResult =
  | { mindMaps: GoalMindMapsView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

function isListed(
  view: ReturnType<typeof toChapterMindMapView>,
): view is Omit<GoalMindMapView, "subject"> {
  return view.status !== "unavailable";
}

function toLessonGroups({
  chapters,
  lessonMaps,
}: {
  chapters: readonly GoalMindMapView[];
  lessonMaps: ReadonlyMap<string, ScopeLessonMap[]>;
}): LessonMapGroup[] {
  return chapters.flatMap(({ chapterId }) => {
    const maps = lessonMaps.get(chapterId) ?? [];

    const open = maps.map((map) => map.lessonId);

    return maps.length > 0 ? [{ chapterId, count: maps.length, lessonIds: open }] : [];
  });
}

function chooseFirstTab({
  chapters,
  lessonGroups,
}: {
  chapters: readonly GoalMindMapView[];
  lessonGroups: readonly LessonMapGroup[];
}): GoalMindMapsView["firstTab"] {
  if (chapters.some((chapter) => chapter.status === "ready")) {
    return "chapters";
  }

  return lessonGroups.some((group) => group.count > 0) ? "lessons" : "chapters";
}

/**
 * Read-only list for the goal's Mind maps page, defaulting to the active goal: every chapter of its
 * scope that can have a map, its lesson maps by chapter, its saved maps, and what making all the
 * chapter maps at once would start.
 */
export async function listGoalMindMaps(
  input: { goalId?: string } = {},
): Promise<GoalMindMapsResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);
  return resolved.status === "ready" ? readGoalMindMaps(resolved.goal) : resolved;
}

/**
 * Uncached, for the apps that read it again as soon as a run's status changes: development keeps a
 * private read and answers the next request with it.
 */
export async function findGoalMindMaps(goalId: string): Promise<GoalMindMapsResult> {
  const owned = await getOwnedGoal(goalId);
  return owned.status === "ready" ? readGoalMindMaps(owned.goal) : owned;
}

/**
 * How many maps an owned goal's Mind maps page shows, without the syllabus that orders them: its
 * chapters' maps, and each lesson's map once.
 */
export async function countGoalMindMaps(goal: Goal): Promise<number> {
  const facts = await loadMindMapChapters({ goal, runs: "read" });

  const listed = facts.flatMap((chapter) => {
    const view = toChapterMindMapView({ facts: chapter, position: chapter.position, saved: false });
    return isListed(view) ? [{ chapter, view }] : [];
  });

  const lessonMaps = await loadScopeLessonMaps({
    chapters: listed.map(({ chapter }) => chapter),
    userId: goal.userId,
  });

  const lessonIds = new Set([...lessonMaps.values()].flat().map(({ lessonId }) => lessonId));

  return listed.filter(({ view }) => view.status === "ready").length + lessonIds.size;
}

async function readGoalMindMaps(goal: Goal): Promise<GoalMindMapsResult> {
  const [facts, numbering, now, savedRows, viewer] = await Promise.all([
    loadMindMapChapters({ goal, runs: "read" }),
    loadChapterNumbering(goal),
    getRequestInstant(),
    readSavedMindMaps(goal.userId),
    readEntitlementViewer(),
  ]);

  const savedKeys = toSavedKeys(savedRows);

  const listed = sortBySyllabus({ chapters: facts, numbering }).flatMap(({ chapter, number }) => {
    const view = toChapterMindMapView({
      facts: chapter,
      position: number.position,
      saved: savedKeys.has(toSavedKey({ kind: "chapter", targetId: chapter.chapterId })),
    });

    return isListed(view)
      ? [
          {
            facts: chapter,
            view: {
              ...view,
              subject: number.subject && { key: number.subject.key, name: number.subject.name },
            },
          },
        ]
      : [];
  });

  const chapters = listed.map((row) => row.view);
  const bulk = sortBulkChapters(chapters);

  const [scopeLessonMaps, ledger, guestSpent] = await Promise.all([
    loadScopeLessonMaps({ chapters: listed.map((row) => row.facts), userId: goal.userId }),
    viewer &&
      readUsageLedger({
        claims: bulk.eligible.flatMap((chapterId) =>
          chapterMapClaims({ chapterId, lessonIds: [] }),
        ),
        now,
        subject: { goalId: goal.id },
        viewer,
      }),
    viewer?.isGuest ? readGuestSpentMicros(now, viewer.organizationId) : null,
  ]);

  const lessonMaps = listFirstLessonPlacements(scopeLessonMaps);
  const lessonGroups = toLessonGroups({ chapters, lessonMaps });

  return inLearnerScript(
    {
      mindMaps: {
        chapters,
        createOffer: offerChapterMaps({ chapters, guestSpent, ledger }),
        firstTab: chooseFirstTab({ chapters, lessonGroups }),
        goal: { displayName: goal.displayName, id: goal.id, title: goal.title },
        lessonGroups,
        saved: toSavedMindMaps({ chapters, facts, goalId: goal.id, lessonMaps, savedRows }),
      },
      status: "ready" as const,
    },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );
}
