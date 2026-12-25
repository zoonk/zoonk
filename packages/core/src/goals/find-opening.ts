import "server-only";
import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import {
  type Course,
  type CourseLevel,
  type Goal,
  type TransactionClient,
  db,
  getPublishedCourseWhere,
  matching,
  sameAs,
  tables,
} from "@zoonk/db";
import { readGoalPurpose } from "@zoonk/utils/goal-purpose";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getLanguageName } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { loadCurrentLanguageLevel } from "../language/levels/current-language-level";
import { getOwnLevel } from "../learner/placement/placement-contract";
import { startableLessonWhere } from "../lesson-player/_utils/lesson-rows";
import { getContentCountryScope } from "../library/content-country";
import { getGoalStartLevel } from "../library/curriculum/goal-course-level";
import { type GoalOpeningSkill } from "../library/curriculum/opening-graph";
import { findBandOpening, findChapterStart } from "./_utils/chapter-start";
import { readCourseStart } from "./course-start-details";
import { readBreadth } from "./goal-breadth";
import { countKnownChapters } from "./instrument-level";

export type OpeningGoal = Pick<
  Goal,
  | "audience"
  | "contentCountry"
  | "details"
  | "kind"
  | "language"
  | "primaryCourseId"
  | "productId"
  | "targetLanguage"
  | "title"
  | "userId"
> & { hasMaterial: boolean; organizationId?: string | null };

export type GoalOpeningLesson = {
  lesson: { id: string; minutes: number; title: string };
  ready: boolean;
  skill: GoalOpeningSkill;
};

const SUBJECT_FORMATS = ["coding", "core", "instrument", "practical"] as const;

const OPENING_COURSE = {
  audience: true,
  country: true,
  id: true,
  instrument: true,
  normalizedTitle: true,
  title: true,
} as const;

type OpeningCourse = Pick<Course, keyof typeof OPENING_COURSE>;

/** Two courses for one goal name no start: the learner's own plan picks it. */
function onlyOne<T>(items: readonly T[]): T | null {
  return items.length === 1 ? (items[0] ?? null) : null;
}

async function findLanguageCourse(
  { language, targetLanguage }: OpeningGoal,
  client: TransactionClient,
): Promise<OpeningCourse | null> {
  if (!targetLanguage) {
    return null;
  }

  const courses = await client.query.courses.findMany({
    columns: OPENING_COURSE,
    where: getPublishedCourseWhere({
      audience: { isNull: true },
      country: { isNull: true },
      format: "language",
      language,
      organization: { slug: AI_ORG_SLUG },
      targetLanguage,
      visibility: "public",
    }),
  });

  const name = normalizeString(getLanguageName({ targetLanguage, userLanguage: language }));
  return onlyOne(courses.filter((course) => course.normalizedTitle === name)) ?? onlyOne(courses);
}

async function findSubjectCourse(
  goal: OpeningGoal,
  details: JsonObject,
  client: TransactionClient,
): Promise<OpeningCourse | null> {
  const breadth = readBreadth(details.breadth);
  const purpose = readGoalPurpose(details.purpose);

  if (!breadth || goal.productId || buildsBoundedPath({ breadth, goalKind: "learn", purpose })) {
    return null;
  }

  const country = details.countryDependent === true ? goal.contentCountry : null;
  const subject = typeof details.subject === "string" ? details.subject : goal.title;

  const courses = await client.query.courses.findMany({
    columns: OPENING_COURSE,
    limit: 2,
    orderBy: { id: "asc" },
    where: getPublishedCourseWhere({
      audience: sameAs(goal.audience),
      country: sameAs(getContentCountryScope({ country, language: goal.language })),
      format: { in: [...SUBJECT_FORMATS] },
      instrument: { isNull: true },
      language: goal.language,
      normalizedTitle: normalizeString(subject),
      organization: { slug: AI_ORG_SLUG },
      productId: { isNull: true },
      targetLanguage: { isNull: true },
      visibility: "public",
    }),
  });

  return onlyOne(courses);
}

async function findOpeningCourse(
  goal: OpeningGoal,
  details: JsonObject,
  client: TransactionClient,
): Promise<OpeningCourse | null> {
  if (readCourseStart(details)) {
    const course = goal.primaryCourseId
      ? await client.query.courses.findFirst({
          columns: OPENING_COURSE,
          where: { id: goal.primaryCourseId },
        })
      : null;

    return course ?? null;
  }

  return goal.kind === "language"
    ? findLanguageCourse(goal, client)
    : findSubjectCourse(goal, details, client);
}

/** The band the learner starts in: a language's level, once placed, outranks the one they gave. */
export async function readGoalStartBand({
  client = db,
  details,
  goal,
}: {
  client?: TransactionClient;
  details: JsonObject;
  goal: Pick<Goal, "details" | "kind" | "targetLanguage" | "userId">;
}): Promise<CourseLevel> {
  const currentLevel = await loadCurrentLanguageLevel(goal, { db: client });

  return getGoalStartLevel({
    details: { ...details, ...(currentLevel && { level: currentLevel }) },
    kind: goal.kind,
  });
}

async function findCourseStart({
  course,
  details,
  goal,
  client,
  skipFinished = true,
}: {
  client: TransactionClient;
  course: OpeningCourse;
  details: JsonObject;
  goal: OpeningGoal;
  skipFinished?: boolean;
}) {
  const { organizationId, userId } = goal;
  const from = { client, organizationId, skipFinished, userId };
  const started = readCourseStart(details);

  if (started?.chapterId) {
    return findChapterStart({
      ...from,
      where: { chapterId: started.chapterId, courseId: course.id },
    });
  }

  if (started && course.instrument) {
    const position = { gte: countKnownChapters(getOwnLevel({ goal })) };
    return findChapterStart({ ...from, where: { courseId: course.id, position } });
  }

  const level = await readGoalStartBand({ client, details, goal });

  // A course started whole opens on its own first chapter, whatever band that is.
  if (started && goal.kind === "learn" && level === "beginner") {
    return findChapterStart({ ...from, where: { courseId: course.id } });
  }

  return findBandOpening({
    ...from,
    courseId: course.id,
    isLanguage: goal.kind === "language",
    level,
  });
}

/**
 * Internal: `goal.userId` comes from the caller's authorization. Null when the goal's own plan has
 * to pick its first lesson.
 */
export async function findOpening(
  goal: OpeningGoal,
  client: TransactionClient = db,
): Promise<GoalOpeningLesson | null> {
  if (goal.hasMaterial || (goal.kind !== "learn" && goal.kind !== "language")) {
    return null;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const course = await findOpeningCourse(goal, details, client);
  const start = course && (await findCourseStart({ client, course, details, goal }));

  if (!start) {
    return null;
  }

  const startable = await client.$count(
    tables.lessons,
    matching.lessons({
      AND: [
        startableLessonWhere(goal.userId),
        { id: start.lesson.id, setAsideAt: { isNull: true } },
      ],
    }),
  );

  return {
    lesson: start.lesson,
    ready: startable > 0,
    skill: {
      ...(course.audience && { audience: course.audience }),
      course: {
        countrySpecific: course.country !== null,
        id: course.id,
        key: toSlug(course.title) || course.id,
        practitioner: course.audience === "practitioner",
        title: course.title,
      },
      skill: { ...start.skill, area: start.skill.area ?? course.title },
    },
  };
}

/**
 * Internal: whether the Library already outlined the band a language learner starts in, even when
 * this learner finished its first chapter. Such a band is never opened with a chapter written beside it.
 */
export async function hasLanguageBand(
  goal: OpeningGoal,
  client: TransactionClient = db,
): Promise<boolean> {
  if (goal.kind !== "language") {
    return false;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const course = await findOpeningCourse(goal, details, client);

  return Boolean(
    course && (await findCourseStart({ client, course, details, goal, skipFinished: false })),
  );
}
