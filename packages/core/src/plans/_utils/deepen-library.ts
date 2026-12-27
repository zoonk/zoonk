import "server-only";
import { type Filter, db, sameAs, sql } from "@zoonk/db";
import { listFinishedLessonIds } from "../../catalog/_utils/finished-lessons";
import { LESSON_IN_USE_SQL } from "../../library/_utils/content-organization";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { LESSON_DOCUMENT } from "../../library/identity/_utils/search-documents";
import {
  findRankedIds,
  orderByIds,
  toTextSearch,
} from "../../library/identity/_utils/text-search-sql";
import { QUICK_LESSON_KEY_WHERE } from "../../library/quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";
import { matchesObjective } from "./deepen-objective";

const lessonSelect = {
  columns: {
    canDo: true,
    description: true,
    estimatedMinutes: true,
    homeChapterId: true,
    id: true,
    language: true,
    level: true,
    organizationId: true,
    targetLanguage: true,
    title: true,
  },
  with: {
    chapters: {
      columns: {},
      with: { chapter: { columns: {}, with: { goalSkills: { columns: { skillId: true } } } } },
    },
    homeChapter: {
      columns: {},
      with: {
        homeCourse: {
          columns: { audience: true, country: true, id: true, isPinned: true, productId: true },
        },
      },
    },
    skills: {
      columns: {},
      with: { skill: { columns: { audience: true, country: true, id: true, name: true } } },
    },
  },
} as const;

export type DeepenLesson = NonNullable<Awaited<ReturnType<typeof loadDeepenAnchor>>>;

function readyLessonWhere(userId: string) {
  return {
    ...libraryRowsVisibleTo(userId),
    NOT: { OR: [QUICK_LESSON_KEY_WHERE, SECOND_TAKE_KEY_WHERE] },
    contentStatus: "completed",
    setAsideAt: { isNull: true },
    steps: { retiredAt: { isNull: true }, staged: false },
  } satisfies Filter<"lessons">;
}

export function loadDeepenAnchor({ lessonId, userId }: { lessonId: string; userId: string }) {
  return db.query.lessons
    .findFirst({ ...lessonSelect, where: { ...readyLessonWhere(userId), id: lessonId } })
    .then((row) => row ?? null);
}

export function loadDeepenAnchors({ lessonIds, userId }: { lessonIds: string[]; userId: string }) {
  return lessonIds.length > 0
    ? db.query.lessons.findMany({
        ...lessonSelect,
        orderBy: { id: "asc" },
        where: { ...readyLessonWhere(userId), id: { in: [...lessonIds] } },
      })
    : Promise.resolve([]);
}

function matchesScope({
  anchor,
  row,
  skillId,
}: {
  anchor: DeepenLesson;
  row: DeepenLesson;
  skillId: string;
}) {
  const home = anchor.homeChapter?.homeCourse;
  const candidateHome = row.homeChapter?.homeCourse;

  const scope = home ?? anchor.skills.find(({ skill }) => skill.id === skillId)?.skill;

  const fitsScope = (candidate: Pick<NonNullable<typeof scope>, "audience" | "country">) =>
    candidate.audience === (scope?.audience ?? null) &&
    candidate.country === (scope?.country ?? null);

  if (
    row.organizationId !== anchor.organizationId ||
    row.language !== anchor.language ||
    row.targetLanguage !== anchor.targetLanguage ||
    (candidateHome && !fitsScope(candidateHome)) ||
    row.skills.some(({ skill }) => !fitsScope(skill))
  ) {
    return false;
  }

  return (
    !candidateHome ||
    candidateHome.id === home?.id ||
    (!candidateHome.isPinned &&
      !(home?.isPinned && home.productId && home.productId === candidateHome.productId))
  );
}

function matchesSkill({
  anchor,
  row,
  skillId,
  skillName,
}: {
  anchor: DeepenLesson;
  row: DeepenLesson;
  skillId: string;
  skillName: string;
}) {
  const inTopicChapter = row.chapters.some(({ chapter }) =>
    chapter.goalSkills.some((tag) => tag.skillId === skillId),
  );

  return (
    (inTopicChapter && row.level === anchor.level) ||
    row.skills.some(
      ({ skill }) =>
        skill.id === skillId || matchesObjective({ objective: skillName, text: skill.name }),
    )
  );
}

const DEFAULT_READY_LESSONS = 2;

export async function findDeepenLessons({
  anchor,
  count = DEFAULT_READY_LESSONS,
  excluded,
  objective,
  organizationId,
  skillId,
  skillName,
  userId,
}: {
  anchor: DeepenLesson;
  count?: number;
  excluded: readonly string[];
  objective: string;
  organizationId: string | null;
  skillId: string;
  skillName: string;
  userId: string;
}): Promise<DeepenLesson[]> {
  const finished = await listFinishedLessonIds({ organizationId, userId });
  const excludedIds = [...new Set([anchor.id, ...excluded, ...finished])];

  const eligible = {
    ...readyLessonWhere(userId),
    language: anchor.language,
    stage: { isNull: true },
    targetLanguage: sameAs(anchor.targetLanguage),
  } satisfies Filter<"lessons">;

  // The topic's chapters hold lessons its plan had no room for, linked to it only by their chapter.
  const sameSkill = await db.query.lessons.findMany({
    ...lessonSelect,
    orderBy: { id: "asc" },
    where: {
      ...eligible,
      AND: [
        { OR: [{ skills: { skillId } }, { chapters: { chapter: { goalSkills: { skillId } } } }] },
      ],
      id: { notIn: [...excludedIds] },
    },
  });

  const matches = (row: DeepenLesson) =>
    matchesScope({ anchor, row, skillId }) &&
    matchesSkill({ anchor, row, skillId, skillName }) &&
    [row.title, row.canDo, row.description].some((text) => matchesObjective({ objective, text }));

  const direct = sameSkill.filter((row) => matches(row));
  const search = toTextSearch({ language: anchor.language, terms: [objective] });

  if (direct.length >= count || !search) {
    return direct.slice(0, count);
  }

  const skip = [...excludedIds, ...sameSkill.map((row) => row.id)];

  const ids = await findRankedIds({
    document: LESSON_DOCUMENT,
    filters: sql`l.language = ${anchor.language}
      AND l.target_language IS NOT DISTINCT FROM ${anchor.targetLanguage}
      AND l.level = ${anchor.level}::"CourseLevel"
      AND l.content_status = 'completed'
      AND l.set_aside_at IS NULL
      AND l.stage IS NULL
      AND l.organization_id IS NOT DISTINCT FROM ${anchor.organizationId}::uuid
      AND ${LESSON_IN_USE_SQL}
      AND (l.visibility = 'public' OR l.owner_id = ${userId}::uuid)
      AND NOT (l.id = ANY(${sql.param(skip)}::uuid[]))`,
    search,
  });

  const near =
    ids.length > 0
      ? await db.query.lessons.findMany({
          ...lessonSelect,
          where: { ...eligible, id: { in: [...ids] } },
        })
      : [];

  return [...direct, ...orderByIds(ids, near).filter((row) => matches(row))].slice(0, count);
}
