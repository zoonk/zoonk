import "server-only";
import { type BrandAnswer } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { writeBrandCulture } from "@zoonk/ai/tasks/brands/write-brand-culture";
import { type BrandPathOptions } from "@zoonk/ai/tasks/brands/write-brand-path";
import { writeOpeningPath } from "@zoonk/ai/tasks/brands/write-opening-path";
import { writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { db, foundRow } from "@zoonk/db";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { readHouseWords } from "../../teams/company/house-words";
import { listCourseRules } from "../../teams/trainings/training-need";
import { type CourseBrief, readBrief } from "./_utils/course-brief";
import {
  findCourseReading,
  loadCulturePages,
  loadOpeningMaterial,
  loadTeamPages,
} from "./company-pages";
import { type CourseTarget } from "./course-target";
import { readWrittenCourse } from "./written-course";

/**
 * The lessons on how the company works that a job's own come after, once they're named. A lesson or a
 * whole course the company took out is never placed again.
 */
async function listCultureLessons({ language, organizationId }: CourseBrief) {
  const culture = await readWrittenCourse({ id: organizationId, kind: "culture", language });

  return culture?.status === "completed"
    ? db.query.chapterLessons.findMany({
        columns: { lessonId: true },
        orderBy: { position: "asc" },
        where: {
          chapter: { homeCourse: { archivedAt: { isNull: true } } },
          chapterId: culture.chapterId,
        },
        with: { lesson: { columns: { title: true } } },
      })
    : [];
}

/** What's placed before the lessons written for this target, never copied. Nothing for any but a job. */
export async function listPlacedLessons(target: CourseTarget): Promise<string[]> {
  const brief = target.kind === "opening" ? await readBrief(target) : null;
  const lessons = brief ? await listCultureLessons(brief) : [];
  return lessons.map((lesson) => lesson.lessonId);
}

export async function findCultureTarget(target: CourseTarget): Promise<CourseTarget | null> {
  const brief = target.kind === "opening" ? await readBrief(target) : null;

  if (!brief) {
    return null;
  }

  const culture = { id: brief.organizationId, kind: "culture", language: brief.language } as const;
  return (await readBrief(culture)) ? culture : null;
}

export type WrittenLessons = {
  chapter: BrandAnswer;
  provenance: LibraryProvenance;
  /** The rules a team's course is held to, each with its lesson's place in `chapter`. */
  rules: { id: string; lesson: number }[];
};

type WriterOptions = Pick<BrandPathOptions, "analytics" | "language">;

async function writeForTeam({
  brief: { need, organizationId },
  courseId,
  options,
}: {
  brief: CourseBrief;
  courseId: string;
  options: WriterOptions;
}) {
  const [company, reading, rules, houseWords] = await Promise.all([
    db.query.organizations
      .findFirst({ columns: { kind: true, name: true }, where: { id: organizationId } })
      .then(foundRow),
    findCourseReading(courseId),
    listCourseRules({ organizationId }, courseId),
    readHouseWords(organizationId),
  ]);

  const written = await writeTeamPath({
    ...options,
    company: company.name,
    drawn: company.kind === "teams",
    houseWords,
    need,
    pages: await loadTeamPages({
      courseId,
      organizationId,
      pickedOnly: reading?.pickedOnly,
      query: `${need.title} ${need.summary}`,
    }),
    rules: rules.map(({ words }) => words),
  });

  return {
    ...written,
    rules: rules.flatMap(({ id }, index) => {
      const lesson = written.taughtIn[index] ?? null;
      return lesson === null ? [] : [{ id, lesson }];
    }),
  };
}

async function writeFor({
  brief,
  courseId,
  options,
  target,
}: {
  brief: CourseBrief;
  courseId: string;
  options: WriterOptions;
  target: CourseTarget;
}) {
  const { need, organizationId } = brief;

  if (target.kind === "team") {
    return writeForTeam({ brief, courseId, options });
  }

  if (target.kind === "culture") {
    const pages = await loadCulturePages({ courseId, organizationId });
    return { ...(await writeBrandCulture({ ...options, company: need.title, pages })), rules: [] };
  }

  const [material, culture] = await Promise.all([
    loadOpeningMaterial({ courseId, openingId: target.id }),
    listCultureLessons(brief),
  ]);

  const written = await writeOpeningPath({
    ...options,
    ...material,
    cultureLessons: culture.map(({ lesson }) => lesson.title),
  });

  return { ...written, rules: [] };
}

export async function writeLessons({
  analytics,
  courseId,
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  courseId: string;
  target: CourseTarget;
  workflowRunId: string;
}): Promise<WrittenLessons | null> {
  const brief = await readBrief(target);

  if (!brief) {
    return null;
  }

  const scope = { ownerId: null, teamId: brief.teamId };

  const options = {
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    language: brief.language,
  };

  const { data, provenance, rules } = await writeFor({ brief, courseId, options, target });
  return { chapter: data, provenance, rules };
}
