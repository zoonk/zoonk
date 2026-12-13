import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { getMistakeSkillIds } from "../../learner/_utils/goal-skill-graph";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readGoalPlan } from "../../learner/_utils/read-goal-plan";
import { loadBlockedTestOutChapters } from "../../learner/test-out/_utils/offer-eligibility";
import { listFinishedLessonIds } from "../../lesson-player/_utils/lesson-runs";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { chapterSelection } from "../../plans/_utils/chapter-selection";
import { NO_CONNECTIONS, readGoalConnections } from "../../plans/goal-connections";
import { loadGoalMap } from "../_utils/goal-map";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { findChapterArea } from "./_utils/chapter-area";
import { buildChapterLessons, buildChapterSummaries } from "./_utils/chapter-lessons";
import { loadChapterContent } from "./_utils/load-chapter-content";
import { releaseChapterLocation } from "./_utils/release-chapter";
import { type ChapterView } from "./chapter-contract";

export type ChapterViewResult =
  | { chapter: ChapterView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

async function loadStudiedSkills({ skillIds, userId }: { skillIds: string[]; userId: string }) {
  const rows = await prisma.learnerSkill.findMany({
    select: { skillId: true },
    where: { reps: { gt: 0 }, skillId: { in: skillIds }, userId },
  });

  return new Set(rows.map((row) => row.skillId));
}

/** Requires an owned goal (active by default); returns not-found for chapters outside its plan. */
async function countChapterMistakes({
  goalId,
  skillIds,
  userId,
}: {
  goalId: string;
  skillIds: readonly string[];
  userId: string;
}): Promise<number> {
  const plan = await readGoalPlan(goalId);
  const inScope = getMistakeSkillIds(plan.skills).filter((id) => skillIds.includes(id));

  return prisma.mistake.count({
    where: { ...openVisibleMistakeWhere, skillId: { in: inScope }, userId },
  });
}

export async function getChapterView({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId?: string;
}): Promise<ChapterViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const map = isUuid(chapterId) ? await loadGoalMap({ goal }) : null;
  const planned = map ? findChapterArea({ chapterId, map }) : null;

  const area =
    planned ?? (map && (await releaseChapterLocation({ chapterId, goal, saved: map.savedPlan })));

  if (!map || !area) {
    return { status: "notFound" };
  }

  const { chapter, lessons, numbering } = await loadChapterContent({ chapterId, goal });

  if (!chapter) {
    return { status: "notFound" };
  }

  const skillIds = [
    ...new Set([
      ...area.skills.map((skill) => skill.skillId),
      ...lessons.flatMap((lesson) => lesson.skillIds),
    ]),
  ];

  cacheTag(getUserSubscriptionCacheTag(goal.userId), getUserProgressCacheTag(goal.userId));

  const [studied, finishedLessonIds, openMistakes, blockedTestOutChapters] = await Promise.all([
    loadStudiedSkills({ skillIds, userId: goal.userId }),
    listFinishedLessonIds({ lessonIds: lessons.map((lesson) => lesson.id), userId: goal.userId }),
    countChapterMistakes({ goalId: goal.id, skillIds, userId: goal.userId }),
    loadBlockedTestOutChapters({
      chapterIds: [chapterId],
      goalId: goal.id,
      known: { goal, plan: map.plan },
      now: new Date(),
      timeZone: getAnswerTimeZone({ goal }),
      userId: goal.userId,
    }),
  ]);

  const lessonStates = buildChapterLessons({
    activeLessonIds: map.activeBlocks.flatMap((block) => block.lessonId ?? []),
    chapterId,
    connections: goal.kind === "learn" ? readGoalConnections(map.savedPlan?.graph) : NO_CONNECTIONS,
    finishedLessonIds,
    items: map.items,
    lessons,
    studied,
  });

  const number = numbering({ chapterId, planPosition: area.position });

  return inLearnerScript(
    {
      chapter: {
        chapter: {
          chapterId: chapter.id,
          level: chapter.level,
          position: number.position,
          state: area.state,
          subject: number.subject && { key: number.subject.key, name: number.subject.shortName },
          title: chapter.title,
        },
        counts: area.counts,
        goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
        lessonChange: chapterSelection({
          chapterId,
          goal,
          includeNewChapter: !planned,
          lessons,
          plan: map.savedPlan,
        })?.change,
        lessons: lessonStates,
        mistakes: { open: openMistakes },
        nextChapterId: area.nextChapterId,
        skills: area.skills,
        summaries: buildChapterSummaries({ lessons, states: lessonStates }),
        testOut: {
          available:
            Boolean(planned) && area.state !== "done" && !blockedTestOutChapters.has(chapterId),
        },
      },
      status: "ready" as const,
    },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );
}
