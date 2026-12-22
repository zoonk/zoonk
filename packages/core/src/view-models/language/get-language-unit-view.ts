import "server-only";
import { type CourseLevel, prisma } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";
import { findLearnerLanguageGoal } from "../../language/_utils/language-goal";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import { loadPracticeCall } from "../../language/conversations/_utils/practice-call";
import { getScenarioRegion } from "../../language/conversations/_utils/unit-scenario";
import { formatLevels } from "../../language/levels/skill-level-rules";
import { findFreshMistakePattern } from "../../language/patterns/find-fresh-pattern";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { type LearnerScope, toLearnerScope } from "../../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readActiveLearnBlocks } from "../../learner/facts/active-learn-blocks";
import { readDuePronunciation } from "../../learner/facts/due-pronunciation";
import { readActiveGoal } from "../../learner/facts/learning-profile";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { loadBlockedTestOutChapters } from "../../learner/test-out/_utils/offer-eligibility";
import { loadTestOutPlan } from "../../learner/test-out/_utils/test-out-plan";
import { listFinishedLessonIds } from "../../lesson-player/_utils/lesson-runs";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { getSkillLevelRows, toIdKey } from "../../library/_utils/shared-rows";
import { readLessonMapSentences } from "../../library/lessons/lesson-map";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";
import { mistakeLearnerText } from "../../mistakes/_utils/mistake-script";
import { chapterSelection } from "../../plans/_utils/chapter-selection";
import { getLearnerSession } from "../../users/get-session";
import { buildPlanLessonRows } from "../_utils/plan-lesson-rows";
import { readLessonSkills } from "./_utils/lesson-skills";
import { loadGrammarTips, loadUnitMistakes, loadUnitWords } from "./_utils/unit-content";
import { type LanguageUnitView } from "./language-view-contract";

export type LanguageUnitViewResult =
  | { status: "notFound" | "notLanguage" | "unauthorized" }
  | { status: "ready"; unit: LanguageUnitView };

async function findVisibleUnit({ chapterId, userId }: { chapterId: string; userId: string }) {
  if (!isUuid(chapterId)) {
    return null;
  }

  return prisma.chapter.findFirst({
    include: {
      lessons: {
        include: {
          lesson: {
            select: {
              contentStatus: true,
              estimatedMinutes: true,
              id: true,
              identityKey: true,
              setAsideAt: true,
              summary: true,
              targetLanguage: true,
              title: true,
            },
          },
        },
        orderBy: { position: "asc" },
        where: { lesson: libraryRowsVisibleTo(userId) },
      },
    },
    where: { ...libraryRowsVisibleTo(userId), id: chapterId },
  });
}

/** What the learner's lessons in the unit teach: each lesson's plan skills, or its item's skill. */
async function readUnitSkills({
  chapterId,
  saved,
}: {
  chapterId: string;
  saved: Promise<SavedPlan | null> | null;
}) {
  const plan = await saved;

  if (!plan) {
    return [];
  }

  const taught = await readLessonSkills(plan);
  const lessons = new Map(taught.map((lesson) => [lesson.lessonId, lesson.skillIds]));

  const items = plan.items.filter(
    (item) => item.kind === "lesson" && item.chapterId === chapterId && item.lessonId,
  );

  return getSkillLevelRows(
    toIdKey(items.flatMap((item) => lessons.get(item.lessonId ?? "") ?? item.skillId ?? [])),
  );
}

/** The band until every skill of the learner's lessons in the unit has its level. */
function formatUnitLevels({
  band,
  skills,
}: {
  band: CourseLevel;
  skills: readonly { cefrLevel: CefrLevel | null }[];
}): string {
  const levels = skills.map((skill) => skill.cefrLevel);
  return formatLevels({ band, levels: levels.every((level) => level !== null) ? levels : [] });
}

/** The unit's lessons as the goal's plan counts them; every lesson is planned without a goal. */
function buildUnitLessonRows({
  chapter,
  goal,
  finishedLessonIds,
  lessonIds,
  savedPlan,
  activeBlocks,
}: {
  chapter: NonNullable<Awaited<ReturnType<typeof findVisibleUnit>>>;
  goal: Awaited<ReturnType<typeof findLearnerLanguageGoal>>;
  finishedLessonIds: ReadonlySet<string>;
  lessonIds: readonly string[];
  savedPlan: SavedPlan | null;
  activeBlocks: readonly { lessonId: string | null }[];
}) {
  const lessonChange = chapterSelection({
    chapterId: chapter.id,
    goal,
    includeNewChapter: goal?.language === chapter.language,
    lessons: chapter.lessons.map((row) => row.lesson),
    plan: savedPlan,
  })?.change;

  const rows = buildPlanLessonRows({
    activeLessonIds: activeBlocks.flatMap((block) => block.lessonId ?? []),
    chapterId: chapter.id,
    finishedLessonIds,
    items: savedPlan?.items ?? [],
    lessons: lessonIds.map((id) => ({ id, skillIds: [] })),
  });

  return { lessonChange, rows };
}

/** Without a goal here, a unit of anyone else's answers with what they learned of it elsewhere. */
function isElsewhere({
  chapter,
  goal,
  learner: { organizationId },
}: {
  chapter: { organizationId: string | null };
  goal: { id: string } | null;
  learner: LearnerScope;
}): boolean {
  return !goal && organizationId !== undefined && chapter.organizationId !== organizationId;
}

export async function getLanguageUnitView({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId?: string;
}): Promise<LanguageUnitViewResult> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const learner = toLearnerScope(session);
  const { userId } = learner;

  const [chapter, activeGoal] = await Promise.all([
    findVisibleUnit({ chapterId, userId }),
    readActiveGoal(session),
  ]);

  if (!chapter) {
    return { status: "notFound" };
  }

  const { targetLanguage } = chapter;

  if (!targetLanguage) {
    return { status: "notLanguage" };
  }

  const goal = await findLearnerLanguageGoal({ activeGoal, goalId, targetLanguage, ...learner });

  if (isElsewhere({ chapter, goal, learner })) {
    return { status: "notFound" };
  }

  const owner = goal ?? learner;

  const lessonIds = chapter.lessons.map(({ lesson }) => lesson.id);

  cacheTag(getUserProgressCacheTag(userId));

  const saved = goal ? readSavedPlan(userId, goal.id) : null;
  const plan = goal ? await loadTestOutPlan(goal.id, { goal, source: saved }) : null;

  const [
    activeBlocks,
    level,
    grammarTips,
    words,
    mistakes,
    pronunciation,
    blockedTestOutChapters,
    unitSkills,
    savedPlan,
    finishedLessonIds,
  ] = await Promise.all([
    goal ? readActiveLearnBlocks(userId, goal.id) : [],
    getSpeakingLevel({ goal, targetLanguage, userId }),
    loadGrammarTips(lessonIds),
    loadUnitWords(lessonIds),
    loadUnitMistakes({ goal: owner, lessonIds }),
    readDuePronunciation(userId, targetLanguage),
    goal
      ? loadBlockedTestOutChapters({
          chapterIds: [chapter.id],
          goalId: goal.id,
          known: { goal, ...(plan && { plan }) },
          now: new Date(),
          timeZone: getAnswerTimeZone({ goal }),
          userId,
        })
      : new Set<string>(),
    readUnitSkills({ chapterId: chapter.id, saved }),
    saved,
    listFinishedLessonIds({ ...learner, lessonIds }),
  ]);

  const chapterIds = [...new Set(plan?.items.flatMap((item) => item.chapterId ?? []))];
  const unitIndex = chapterIds.indexOf(chapter.id);

  const { lessonChange, rows } = buildUnitLessonRows({
    activeBlocks,
    chapter,
    finishedLessonIds,
    goal,
    lessonIds,
    savedPlan,
  });

  const done = new Set(rows.flatMap((row) => (row.done ? [row.lessonId] : [])));

  const pattern =
    mistakes.length > 0
      ? await findFreshMistakePattern({
          language: targetLanguage,
          mistakeIds: mistakes.map((mistake) => mistake.id),
          organizationId: owner.organizationId,
          userId,
        })
      : null;

  const summaries = chapter.lessons.flatMap(({ lesson }) => {
    const ideas = done.has(lesson.id) ? readLessonMapSentences(lesson.summary) : [];
    return ideas.length > 0 ? [{ ideas, lessonId: lesson.id, title: lesson.title }] : [];
  });

  const result: LanguageUnitViewResult = {
    status: "ready",
    unit: {
      canTestOut:
        Boolean(goal) &&
        rows.some((row) => row.plan === "planned" && !row.done) &&
        !blockedTestOutChapters.has(chapter.id),
      conversation: await loadPracticeCall({
        chapterId: chapter.id,
        level,
        targetRegion: getScenarioRegion(goal),
      }),
      goalId: goal?.id ?? null,
      grammarTips,
      lessonChange,
      lessons: chapter.lessons.map(({ lesson }, index) => ({
        done: done.has(lesson.id),
        lessonId: lesson.id,
        minutes: getDefaultLessonMinutes(lesson),
        plan: rows[index]?.plan ?? "planned",
        state: rows[index]?.state ?? "upcoming",
        title: lesson.title,
        written: lesson.contentStatus === "completed",
      })),
      mistakes,
      pattern,
      pronunciation,
      summaries,
      unit: {
        chapterId: chapter.id,
        description: chapter.description,
        levelRange: formatUnitLevels({ band: chapter.level, skills: unitSkills }),
        nextChapterId: unitIndex === -1 ? null : (chapterIds[unitIndex + 1] ?? null),
        objectives: chapter.objectives,
        position: unitIndex === -1 ? null : unitIndex + 1,
        title: chapter.title,
      },
      words,
    },
  };

  return inLearnerScript(result, {
    language: targetLanguage,
    learnerText: mistakeLearnerText,
    userId,
  });
}
