import "server-only";
import { type Filter, and, not, prisma, related, sql } from "@zoonk/db";
import { listFinishedLessonIds } from "../../catalog/_utils/finished-lessons";
import { LESSON_IN_USE_SQL } from "../../library/_utils/content-organization";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { LESSON_DOCUMENT } from "../../library/identity/_utils/search-documents";
import {
  findRankedIds,
  orderByIds,
  toTextSearch,
} from "../../library/identity/_utils/text-search-sql";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { QUICK_LESSON_KEY_WHERE } from "../../library/quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";
import { matchesObjective } from "./deepen-objective";

async function readLessons(where: Filter<"Lesson">) {
  const lessons = await prisma.orm.public.Lesson.where(where)
    .orderBy((lesson) => lesson.id.asc())
    .select(
      "canDo",
      "description",
      "estimatedMinutes",
      "homeChapterId",
      "id",
      "language",
      "level",
      "organizationId",
      "targetLanguage",
      "title",
    )
    .include("homeChapter", (chapters) =>
      chapters
        .select("id")
        .include("homeCourse", (courses) =>
          courses.select("audience", "country", "id", "isPinned", "productId"),
        ),
    )
    .include("skills", (tags) =>
      tags
        .select("skillId")
        .include("skill", (skills) => skills.select("audience", "country", "id", "name")),
    )
    .all();

  return lessons.map((lesson) => ({
    ...lesson,
    skills: lesson.skills.map((tag) => ({ skill: related(tag.skill) })),
  }));
}

export type DeepenLesson = Awaited<ReturnType<typeof readLessons>>[number];

function readyLessonWhere(userId: string): Filter<"Lesson"> {
  const visible = libraryRowsVisibleTo(userId);

  return (lesson, tools) =>
    and(
      visible(lesson),
      not(QUICK_LESSON_KEY_WHERE(lesson, tools)),
      not(SECOND_TAKE_KEY_WHERE(lesson, tools)),
      lesson.contentStatus.eq("completed"),
      lesson.setAsideAt.isNull(),
      lesson.steps.some(CURRENT_STEPS),
    );
}

export async function loadDeepenAnchors({
  lessonIds,
  userId,
}: {
  lessonIds: string[];
  userId: string;
}): Promise<DeepenLesson[]> {
  const ready = readyLessonWhere(userId);

  return lessonIds.length > 0
    ? readLessons((lesson, tools) => and(ready(lesson, tools), lesson.id.in(lessonIds)))
    : [];
}

export async function loadDeepenAnchor({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<DeepenLesson | null> {
  const [anchor] = await loadDeepenAnchors({ lessonIds: [lessonId], userId });
  return anchor ?? null;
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

  const ready = readyLessonWhere(userId);

  const eligible: Filter<"Lesson"> = (lesson, tools) =>
    and(
      ready(lesson, tools),
      lesson.language.eq(anchor.language),
      lesson.targetLanguage.eq(anchor.targetLanguage),
    );

  const sameSkill = await readLessons((lesson, tools) =>
    and(eligible(lesson, tools), lesson.id.notIn(excludedIds), lesson.skills.some({ skillId })),
  );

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
      AND l.organization_id IS NOT DISTINCT FROM ${anchor.organizationId}::uuid
      AND ${LESSON_IN_USE_SQL}
      AND (l.visibility = 'public' OR l.owner_id = ${userId}::uuid)
      AND NOT (l.id = ANY(${skip}::uuid[]))`,
    search,
  });

  const near =
    ids.length > 0
      ? await readLessons((lesson, tools) => and(eligible(lesson, tools), lesson.id.in(ids)))
      : [];

  return [...direct, ...orderByIds(ids, near).filter((row) => matches(row))].slice(0, count);
}
