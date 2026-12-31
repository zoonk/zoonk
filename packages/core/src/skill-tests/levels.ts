import "server-only";
import { type SkillTest, type TransactionClient, asc, db, getOpenCourseWhere } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { isTTSSupportedLanguage, toCanonicalLanguage } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import {
  getAllowanceCacheTag,
  getCertificatesCacheTag,
  getLearningProfileCacheTag,
  getPersonCacheTag,
} from "../cache/tags";
import { toOwnTier } from "../entitlements/_utils/claim-payer";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { includesSkillTests } from "../entitlements/limits";
import { getSession } from "../users/get-session";
import {
  type SkillTestOptions,
  type SkillTestQuery,
  type SkillTestResult,
  type SkillTestTarget,
  TESTED_LEVELS,
  WRITING_WORDS,
  passRules,
  skillTestTargetSchema,
} from "./skill-test-contract";
import { findStudiedLevel } from "./studied-level";

const RETRY_DAYS = 14;

/** Enough to tell a level from the next. */
const MAX_TOPICS = 3;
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

  const isWaiting = date !== null && date.getTime() > Date.now();

  return {
    failedId: (isWaiting && failed[0]?.id) || null,
    openId: own.find((row) => !row.finishedAt)?.id ?? null,
    retryAt: isWaiting ? date.toISOString() : null,
    testedAt: own.find((row) => row.passed)?.finishedAt?.toISOString() ?? null,
  };
}

const LIBRARY = { organization: { slug: AI_ORG_SLUG }, visibility: "public" } as const;

export function library(language: string) {
  return getOpenCourseWhere({ language, ...LIBRARY });
}

/** A course's test is in the course's own language, whatever the app's. */
export async function findTestLanguage({
  language,
  target,
}: {
  language: string;
  target: SkillTestTarget;
}) {
  if (target.kind !== "course") {
    return language;
  }

  const course = await db.query.courses.findFirst({
    columns: { language: true },
    where: { AND: [getOpenCourseWhere(LIBRARY), { id: target.courseId }] },
  });

  return course?.language ?? language;
}
type Option = {
  target: SkillTestTarget;
  title: string | null;
  topics: string[];
  writingWords: number | null;
};

function languageOptions(code: string): Option[] {
  const targetLanguage = toCanonicalLanguage(code);

  return isTTSSupportedLanguage(targetLanguage)
    ? CEFR_LEVELS.map((level) => ({
        target: { kind: "languageLevel", level, targetLanguage },
        title: null,
        topics: [],
        writingWords: WRITING_WORDS[level],
      }))
    : [];
}

async function options({
  language,
  courseId,
  query,
  targetLanguage,
}: Omit<SkillTestQuery, "skillId">): Promise<Option[]> {
  if (targetLanguage) {
    return languageOptions(targetLanguage);
  }

  const normalized = query ? normalizeString(query) : null;

  if (!courseId && !normalized) {
    return [];
  }

  const courses = await db.query.courses.findMany({
    columns: { id: true, normalizedTitle: true, targetLanguage: true, title: true },
    limit: 20,
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: {
      AND: [
        courseId ? getOpenCourseWhere(LIBRARY) : library(language),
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
        with: { chapter: { columns: { title: true } } },
      },
    },
  });

  const named = courses.filter((course) => course.normalizedTitle === normalized);

  return (named.length > 0 ? named : courses).flatMap((course): Option[] =>
    course.targetLanguage
      ? languageOptions(course.targetLanguage)
      : TESTED_LEVELS.flatMap((courseLevel) => {
          const chapters = course.courseChapters.filter((row) => row.level === courseLevel);

          return chapters.length > 0
            ? [
                {
                  target: { courseId: course.id, courseLevel, kind: "course" as const },
                  title: course.title,
                  topics: chapters.slice(0, MAX_TOPICS).map(({ chapter }) => chapter.title),
                  writingWords: null,
                },
              ]
            : [];
        }),
  );
}

/** A skill they finished here is tested at its own level; one they typed, at any the Library has. */
async function skillOptions({
  language,
  skillId,
  userId,
}: {
  language: string;
  skillId: string;
  userId: string;
}): Promise<Option[]> {
  const [earned, typed] = await Promise.all([
    db.query.certificates.findFirst({ where: { id: skillId, userId } }),
    db.query.profileSkills.findFirst({ columns: { name: true }, where: { id: skillId, userId } }),
  ]);

  if (!earned) {
    return typed?.name ? options({ language, query: typed.name }) : [];
  }

  const { courseId, courseLevel, level, targetLanguage } = earned;

  const levels = await options({
    courseId: targetLanguage ? undefined : (courseId ?? undefined),
    language: earned.language,
    targetLanguage: targetLanguage ?? undefined,
  });

  return levels.filter(({ target }) =>
    target.kind === "course" ? target.courseLevel === courseLevel : target.level === level,
  );
}

export async function listSkillTests({
  skillId,
  ...query
}: SkillTestQuery): Promise<SkillTestOptions | null> {
  const userId = await ownUser();

  if (!userId) {
    return null;
  }

  const [levels, condition, viewer] = await Promise.all([
    skillId ? skillOptions({ language: query.language, skillId, userId }) : options(query),
    db.query.learnerConditions.findFirst({ columns: { userId: true }, where: { userId } }),
    getEntitlementViewerFor(userId),
  ]);

  const targets = levels.map(({ target }) => target);

  const [history, studied] =
    targets.length > 0
      ? await Promise.all([
          db.query.skillTests.findMany({
            columns: { finishedAt: true, id: true, key: true, kind: true, passed: true },
            orderBy: { startedAt: "desc" },
            where: { key: { in: targets.map((target) => levelKey(target)) }, userId },
          }),
          findStudiedLevel({ targets, userId }),
        ])
      : [[], null];

  const suggested = studied ?? targets[0];

  return {
    access: viewer && includesSkillTests(toOwnTier(viewer)) ? "open" : "plusRequired",
    moreTime: Boolean(condition),
    options: levels.map((option) => ({
      ...option,
      ...progress(history, option.target),
      isSuggested: option.target === suggested,
    })),
    passRules,
  };
}

/** For the sheet of one's own skill, which a browser reads ahead so it opens on the tap. */
export async function getSkillTests(query: SkillTestQuery): Promise<SkillTestOptions | null> {
  "use cache: private";

  const userId = await ownUser();

  if (userId) {
    cacheTag(
      getAllowanceCacheTag(userId),
      getCertificatesCacheTag(userId),
      getLearningProfileCacheTag(userId),
      getPersonCacheTag(userId),
    );
  }

  return listSkillTests(query);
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
        const known = topics.get(id);

        topics.set(id, {
          chapterId,
          lessonId,
          name,
          skillId: id,
          ...known,
          lessonCount: (known?.lessonCount ?? 0) + 1,
        });
      }
    }

    for (const {
      skill: { id, name },
    } of chapter.goalSkills) {
      if (!topics.has(id)) {
        topics.set(id, { chapterId, lessonCount: 0, lessonId: null, name, skillId: id });
      }
    }
  }

  return [...topics.values()];
}
