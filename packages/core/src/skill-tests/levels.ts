import "server-only";
import { type SkillTest, type TransactionClient, asc, db, getOpenCourseWhere } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { isTTSSupportedLanguage, toCanonicalLanguage } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { getSession } from "../users/get-session";
import {
  type SkillTestOptions,
  type SkillTestQuery,
  type SkillTestResult,
  type SkillTestTarget,
  passRules,
  skillTestTargetSchema,
} from "./skill-test-contract";

const RETRY_DAYS = 14;
const DAY_MS = 86_400_000;

export async function ownUser() {
  const session = await getSession();
  return session && !session.user.isAnonymous ? session.user.id : null;
}

export function levelKey(target: SkillTestTarget) {
  return target.kind === "course"
    ? `${target.courseId}:${target.courseLevel}`
    : `${target.targetLanguage}:${target.level}`;
}
export function targetOf({ courseId, courseLevel, kind, targetLanguage, level }: SkillTest) {
  return skillTestTargetSchema.parse(
    kind === "course" ? { courseId, courseLevel, kind } : { kind, level, targetLanguage },
  );
}

type History = Pick<SkillTest, "id" | "finishedAt" | "passed" | "key" | "kind">;
export function progress(history: History[], target: SkillTestTarget) {
  const own = history.filter((row) => row.kind === target.kind && row.key === levelKey(target));
  const failed = own.filter((row) => row.passed === false);
  const last = failed[0]?.finishedAt;

  const date = last
    ? new Date(last.getTime() + (failed.length > 1 ? RETRY_DAYS : 3) * DAY_MS)
    : null;

  return {
    openId: own.find((row) => !row.finishedAt)?.id ?? null,
    retryAt: date?.toISOString() ?? null,
    testedAt: own.find((row) => row.passed)?.finishedAt?.toISOString() ?? null,
  };
}

export function library(language: string) {
  return getOpenCourseWhere({
    language,
    organization: { slug: AI_ORG_SLUG },
    visibility: "public",
  });
}
type Option = { target: SkillTestTarget; title: string | null };

function languageOptions(code: string): Option[] {
  const targetLanguage = toCanonicalLanguage(code);

  return isTTSSupportedLanguage(targetLanguage)
    ? CEFR_LEVELS.map((level) => ({
        target: { kind: "languageLevel", level, targetLanguage },
        title: null,
      }))
    : [];
}

async function options({
  language,
  courseId,
  query,
  targetLanguage,
}: SkillTestQuery): Promise<Option[]> {
  if (targetLanguage) {
    return languageOptions(targetLanguage);
  }

  const normalized = query ? normalizeString(query) : null;

  if (!courseId && !normalized) {
    return [];
  }

  const courses = await db.query.courses.findMany({
    columns: { id: true, targetLanguage: true, title: true },
    limit: 20,
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: {
      AND: [
        library(language),
        courseId
          ? { id: courseId }
          : { normalizedTitle: { ilike: `%${escapeLike(normalized ?? "")}%` } },
      ],
    },
    with: {
      courseChapters: {
        columns: { level: true },
        orderBy: { position: "asc" },
        where: {
          chapter: { OR: [{ goalSkills: true }, { lessons: { lesson: { skills: true } } }] },
        },
      },
    },
  });

  return courses.flatMap((course): Option[] =>
    course.targetLanguage
      ? languageOptions(course.targetLanguage)
      : [...new Set(course.courseChapters.map((row) => row.level))].map((courseLevel) => ({
          target: { courseId: course.id, courseLevel, kind: "course" },
          title: course.title,
        })),
  );
}

export async function listSkillTests(query: SkillTestQuery): Promise<SkillTestOptions | null> {
  const userId = await ownUser();

  if (!userId) {
    return null;
  }

  const [levels, condition] = await Promise.all([
    options(query),
    db.query.learnerConditions.findFirst({ columns: { userId: true }, where: { userId } }),
  ]);

  const history =
    levels.length > 0
      ? await db.query.skillTests.findMany({
          columns: { finishedAt: true, id: true, key: true, kind: true, passed: true },
          orderBy: { startedAt: "desc" },
          where: { key: { in: levels.map((row) => levelKey(row.target)) }, userId },
        })
      : [];

  return {
    moreTime: Boolean(condition),
    options: levels.map((option) => ({ ...option, ...progress(history, option.target) })),
    passRules,
  };
}

export type Topic = SkillTestResult["topics"][number];

export async function courseTopics(
  tx: TransactionClient,
  target: Extract<SkillTestTarget, { kind: "course" }>,
  language: string,
) {
  const skill = { columns: { id: true, name: true } } as const;

  const visible = {
    skill: {
      language,
      organizationId: { isNull: true },
      ownerId: { isNull: true },
      visibility: "public",
    },
  } as const;

  const chapters = await tx.query.courseChapters.findMany({
    columns: { chapterId: true },
    orderBy: { position: "asc" },
    where: {
      course: { AND: [library(language), { targetLanguage: { isNull: true } }] },
      courseId: target.courseId,
      level: target.courseLevel,
    },
    with: {
      chapter: {
        columns: {},
        with: {
          goalSkills: { columns: {}, where: visible, with: { skill } },
          lessons: {
            columns: { lessonId: true },
            orderBy: { position: "asc" },
            with: {
              lesson: {
                columns: {},
                with: { skills: { columns: {}, where: visible, with: { skill } } },
              },
            },
          },
        },
      },
    },
  });

  const topics = new Map<string, Topic>();

  for (const { chapterId, chapter } of chapters) {
    for (const { lessonId, lesson } of chapter.lessons) {
      for (const {
        skill: { id, name },
      } of lesson.skills) {
        if (!topics.has(id)) {
          topics.set(id, { chapterId, lessonId, name, skillId: id });
        }
      }
    }

    for (const {
      skill: { id, name },
    } of chapter.goalSkills) {
      if (!topics.has(id)) {
        topics.set(id, { chapterId, lessonId: null, name, skillId: id });
      }
    }
  }

  return [...topics.values()];
}
