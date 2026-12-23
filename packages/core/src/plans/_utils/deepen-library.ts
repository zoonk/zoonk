import "server-only";
import { type LessonGetPayload, prisma, sql } from "@zoonk/db";
import { listFinishedLessonIds } from "../../catalog/_utils/finished-lessons";
import {
  COURSE_ORGANIZATION_SELECT,
  LESSON_IN_USE_SQL,
  getContentOrganizationId,
  toLessonOwnedBySql,
} from "../../library/_utils/content-organization";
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
  canDo: true,
  description: true,
  estimatedMinutes: true,
  homeChapter: {
    select: {
      homeCourse: {
        select: {
          ...COURSE_ORGANIZATION_SELECT,
          audience: true,
          country: true,
          id: true,
          isPinned: true,
          productId: true,
        },
      },
      organizationId: true,
    },
  },
  homeChapterId: true,
  id: true,
  language: true,
  level: true,
  organizationId: true,
  skills: {
    select: { skill: { select: { audience: true, country: true, id: true, name: true } } },
  },
  targetLanguage: true,
  title: true,
} as const;

export type DeepenLesson = LessonGetPayload<{ select: typeof lessonSelect }>;

function readyLessonWhere(userId: string) {
  return {
    ...libraryRowsVisibleTo(userId),
    NOT: [QUICK_LESSON_KEY_WHERE, SECOND_TAKE_KEY_WHERE],
    contentStatus: "completed" as const,
    setAsideAt: null,
    steps: { some: { retiredAt: null, staged: false } },
  };
}

export function loadDeepenAnchor({ lessonId, userId }: { lessonId: string; userId: string }) {
  return prisma.lesson.findFirst({
    select: lessonSelect,
    where: { ...readyLessonWhere(userId), id: lessonId },
  });
}

export function loadDeepenAnchors({ lessonIds, userId }: { lessonIds: string[]; userId: string }) {
  return lessonIds.length > 0
    ? prisma.lesson.findMany({
        orderBy: { id: "asc" },
        select: lessonSelect,
        where: { ...readyLessonWhere(userId), id: { in: lessonIds } },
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
    getContentOrganizationId(row) !== getContentOrganizationId(anchor) ||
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
  row,
  skillId,
  skillName,
}: {
  row: DeepenLesson;
  skillId: string;
  skillName: string;
}) {
  return row.skills.some(
    ({ skill }) =>
      skill.id === skillId || matchesObjective({ objective: skillName, text: skill.name }),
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
    stage: null,
    targetLanguage: anchor.targetLanguage,
  };

  const sameSkill = await prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: lessonSelect,
    where: { ...eligible, id: { notIn: excludedIds }, skills: { some: { skillId } } },
  });

  const matches = (row: DeepenLesson) =>
    matchesScope({ anchor, row, skillId }) &&
    matchesSkill({ row, skillId, skillName }) &&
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
      AND ${toLessonOwnedBySql(getContentOrganizationId(anchor))}
      AND ${LESSON_IN_USE_SQL}
      AND (l.visibility = 'public' OR l.owner_id = ${userId}::uuid)
      AND NOT (l.id = ANY(${skip}::uuid[]))`,
    search,
  });

  const near =
    ids.length > 0
      ? await prisma.lesson.findMany({
          select: lessonSelect,
          where: { ...eligible, id: { in: ids } },
        })
      : [];

  return [...direct, ...orderByIds(ids, near).filter((row) => matches(row))].slice(0, count);
}
