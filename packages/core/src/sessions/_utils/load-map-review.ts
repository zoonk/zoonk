import { type Goal, prisma } from "@zoonk/db";
import "server-only";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { type GoalPlanSource } from "../../learner/_utils/goal-plan-source";
import { loadPlanEntries } from "../../learner/_utils/goal-skill-graph";
import { readItemSkillRows } from "../../learner/_utils/plan-library-rows";
import { type readSavedMindMaps } from "../../learner/facts/saved-mind-maps";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { loadMindMapChapters } from "../../mind-maps/_utils/load-mind-map-chapters";
import { getMindMapStatus } from "../../mind-maps/_utils/mind-map-view";
import { toSavedKey, toSavedKeys } from "../../mind-maps/_utils/saved-mind-map-views";
import {
  listFirstLessonPlacements,
  loadScopeLessonMaps,
} from "../../mind-maps/_utils/scope-lesson-maps";
import { sortBySyllabus } from "../../mind-maps/_utils/syllabus-order";
import { loadExamFacts } from "../../plans/_utils/planner-exam-facts";
import { readCourseWeights } from "../../plans/planner/course-weights";
import { weighGraphForExam } from "../../plans/planner/exam-weights";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { loadChapterNumbering } from "../../view-models/syllabus/_utils/chapter-numbers";
import { type StudyMapRef } from "../map-review-contract";
import { type ReviewMapCandidate, pickMapReview } from "./pick-map-review";

type MapSource = Awaited<ReturnType<typeof loadPlanEntries>>;
type Chapter = Awaited<ReturnType<typeof loadMindMapChapters>>[number];

function getChapterSkills(chapter: Chapter, source: MapSource) {
  if (!source) {
    return [];
  }

  const members = new Set(
    source.plan.items.flatMap((item) =>
      item.chapterId === chapter.chapterId ||
      (item.lessonId && chapter.lessonIds.includes(item.lessonId))
        ? [item.id]
        : [],
    ),
  );

  return source.allEntries.flatMap((entry) =>
    members.has(entry.planItemId) || entry.areaId === chapter.chapterId ? [entry.skillId] : [],
  );
}

async function loadFinishedLessons({
  goal,
  lessonIds,
  now,
}: {
  goal: Goal;
  lessonIds: string[];
  now: Date;
}) {
  if (lessonIds.length === 0) {
    return new Set<string>();
  }

  const rows = await prisma.$queryRaw<{ lessonId: string }[]>`
    SELECT DISTINCT content_ids->>'lessonId' AS "lessonId"
    FROM learning_events
    WHERE user_id = ${goal.userId}::uuid
      AND ended_at <= ${now}
      AND kind IN ('lesson', 'review')
      AND lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND}
      AND content_ids->>'lessonId' = ANY(${lessonIds}::text[])
  `;

  return new Set(rows.map((row) => row.lessonId));
}

/** Reads through the shared client and its request caches, so load it before a transaction opens. */
export async function loadMapReview({
  blueprint,
  goal,
  now,
  readSaves,
  source,
}: {
  blueprint?: LearnerExamBlueprint | null;
  goal: Goal;
  now: Date;
  readSaves?: typeof readSavedMindMaps;
  source?: GoalPlanSource;
}): Promise<StudyMapRef[]> {
  const [facts, numbering, cachedSaves] = await Promise.all([
    loadMindMapChapters({ goal }),
    loadChapterNumbering(goal),
    readSaves?.(goal.userId),
  ]);

  const chapters = sortBySyllabus({
    chapters: facts.filter((chapter) => chapter.canHaveMap),
    numbering,
  }).map(({ chapter }) => chapter);

  if (chapters.length === 0) {
    return [];
  }

  const [scopeLessonMaps, savedRows] = await Promise.all([
    loadScopeLessonMaps({ chapters, userId: goal.userId }),
    cachedSaves ??
      prisma.savedMindMap.findMany({
        select: { kind: true, targetId: true },
        where: {
          OR: [
            { kind: "chapter", targetId: { in: chapters.map((chapter) => chapter.chapterId) } },
            {
              kind: "lesson",
              targetId: { in: [...new Set(chapters.flatMap((chapter) => chapter.lessonIds))] },
            },
          ],
          userId: goal.userId,
        },
      }),
  ]);

  const saved = toSavedKeys(savedRows);
  const lessonMaps = listFirstLessonPlacements(scopeLessonMaps);

  const refs = chapters.flatMap((chapter) => {
    const { chapterId } = chapter;
    const ready = getMindMapStatus({ ...chapter, now }) === "ready";

    return [
      ...(ready ? [{ chapterId, lessonId: null }] : []),
      ...(lessonMaps.get(chapterId) ?? []).map(({ lessonId }) => ({ chapterId, lessonId })),
    ];
  });

  const candidates = refs.map((ref, order) => ({
    order,
    ref,
    saved: saved.has(mapSaveKey(ref)),
    skillIds: [],
    studied: false,
  }));

  if (candidates.length === 0 || candidates.some((candidate) => candidate.saved)) {
    return pickMapReview({ candidates, weights: new Map() });
  }

  return loadSuggestedMaps({ blueprint, candidates, chapters, goal, now, source });
}

function mapSaveKey({ chapterId, lessonId }: StudyMapRef) {
  return lessonId
    ? toSavedKey({ kind: "lesson", targetId: lessonId })
    : toSavedKey({ kind: "chapter", targetId: chapterId });
}

async function loadSuggestedMaps({
  blueprint,
  candidates,
  chapters,
  goal,
  now,
  source,
}: {
  blueprint?: LearnerExamBlueprint | null;
  candidates: readonly ReviewMapCandidate[];
  chapters: readonly Chapter[];
  goal: Goal;
  now: Date;
  source?: GoalPlanSource;
}) {
  const lessonIds = [...new Set(chapters.flatMap((chapter) => chapter.lessonIds))];
  const plan = await loadPlanEntries({ goalId: goal.id, source, withLeftOut: false });
  const graph = parsePlanGraph(plan?.plan.graph);
  const picks = readExamPicks(plan?.plan.settings);

  const explicitLessons = new Set(plan?.plan.items.flatMap((item) => item.lessonId ?? []));

  const unresolvedLessons = candidates.flatMap(({ ref }) =>
    ref.lessonId && !explicitLessons.has(ref.lessonId) ? [ref.lessonId] : [],
  );

  const [exam, done, fallback] = await Promise.all([
    loadExamFacts({ blueprint, goal, graph, picks }),
    loadFinishedLessons({ goal, lessonIds, now }),
    readItemSkillRows({ chapterIds: [], lessonIds: unresolvedLessons }, prisma),
  ]);

  for (const item of plan?.plan.items ?? []) {
    if (item.lessonId && item.status === "done") {
      done.add(item.lessonId);
    }
  }

  const skills = weighGraphForExam({
    areaShares: exam.areaShares,
    courseWeights: readCourseWeights(goal.details),
    graph,
    topicLevels: exam.topicLevels,
  }).skills;

  const weights = new Map(
    skills.map((skill) => [plan?.survivorOf(skill.skillId) ?? skill.skillId, skill]),
  );

  const chaptersById = new Map(chapters.map((chapter) => [chapter.chapterId, chapter]));
  const entriesByItem = Map.groupBy(plan?.allEntries ?? [], (entry) => entry.planItemId);
  const itemsByLesson = Map.groupBy(plan?.plan.items ?? [], (item) => item.lessonId);
  const librarySkills = Map.groupBy(fallback.lessonSkills, (row) => row.lessonId);

  const ranked = candidates.map((candidate): ReviewMapCandidate => {
    const { ref } = candidate;
    const chapter = chaptersById.get(ref.chapterId);

    if (!chapter) {
      return candidate;
    }

    const { lessonId } = ref;

    const lessonSkills = lessonId
      ? (itemsByLesson.get(lessonId) ?? []).flatMap((item) =>
          (entriesByItem.get(item.id) ?? []).map((entry) => entry.skillId),
        )
      : [];

    const coverage = lessonId
      ? [
          ...lessonSkills,
          ...(librarySkills.get(lessonId) ?? []).map(
            (row) => plan?.survivorOf(row.skillId) ?? row.skillId,
          ),
        ]
      : getChapterSkills(chapter, plan);

    return {
      ...candidate,
      skillIds: coverage,
      studied: lessonId ? done.has(lessonId) : chapter.lessonIds.some((id) => done.has(id)),
    };
  });

  return pickMapReview({ candidates: ranked, weights });
}
