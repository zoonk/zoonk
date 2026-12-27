import "server-only";
import {
  type CourseDetails,
  type CourseDetailsParams,
  generateCourseDetails,
} from "@zoonk/ai/tasks/courses/course-details";
import { asc, db, eq, foundRow, tables } from "@zoonk/db";
import { type CourseCategory } from "@zoonk/utils/categories";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag } from "../../cache/tags";
import { toExamPage } from "../../exams/page/to-exam-page";
import { loadCourseExam } from "../../goals/_utils/course-exam";
import { type LibraryProvenance } from "../_utils/library-rows";
import { findOrCreateLanguageCourse } from "../curriculum/find-or-create-goal-course";

type DetailsAnalytics = CourseDetailsParams["analytics"];

const MAX_PROMPT_CHAPTERS = 30;
const MAX_PROMPT_TOPICS = 8;

function findCourse(courseId: string) {
  return db.query.courses
    .findFirst({
      where: { id: courseId },
      with: {
        categories: { columns: { category: true } },
        courseChapters: {
          limit: MAX_PROMPT_CHAPTERS,
          orderBy: (row) => [asc(row.level), asc(row.position)],
          with: { chapter: { columns: { description: true, title: true } } },
        },
        organization: { columns: { slug: true } },
      },
    })
    .then((row) => row ?? null);
}

/** An exam's page has no chapters: its copy is written from what its notice says is on the test. */
async function listSyllabus(courseId: string): Promise<CourseDetailsParams["chapters"]> {
  const blueprint = await loadCourseExam(courseId);
  const parts = blueprint ? toExamPage({ blueprint, now: new Date() }).parts : [];

  return parts.flatMap((part) =>
    [...part.subjects, ...part.choices.flatMap((choice) => choice.options)].map((subject) => ({
      description: subject.topics.slice(0, MAX_PROMPT_TOPICS).join("; "),
      level: part.name ?? "exam",
      title: subject.name,
    })),
  );
}

async function listPromptChapters(course: DetailsCourse): Promise<CourseDetailsParams["chapters"]> {
  return course.format === "exam"
    ? listSyllabus(course.id)
    : course.courseChapters.map((placement) => ({
        description: placement.chapter.description,
        level: placement.level,
        title: placement.chapter.title,
      }));
}

type DetailsCourse = NonNullable<Awaited<ReturnType<typeof findCourse>>>;

function findMissingDetails(course: DetailsCourse) {
  return {
    categories: course.categories.length === 0,
    description: !course.description,
    landingPage: course.landingPage === null,
  };
}

type MissingDetails = ReturnType<typeof findMissingDetails>;

/** A whole exam's course is only ever prep for it, so it's never among the languages. */
function getFormatCategories(course: DetailsCourse): CourseCategory[] {
  if (course.format === "exam") {
    return ["exams"];
  }

  return course.targetLanguage ? ["languages"] : [];
}

function needsModel({ course, missing }: { course: DetailsCourse; missing: MissingDetails }) {
  return (
    missing.description ||
    missing.landingPage ||
    (missing.categories && getFormatCategories(course).length === 0)
  );
}

function getCategories({
  course,
  details,
}: {
  course: DetailsCourse;
  details: CourseDetails | null;
}): CourseCategory[] {
  const formatCategories = getFormatCategories(course);
  return formatCategories.length > 0 ? formatCategories : (details?.categories ?? []);
}

function toDetailsProvenanceData(provenance: LibraryProvenance) {
  return {
    detailsGeneratedAt: new Date(provenance.generatedAt),
    detailsModel: provenance.model,
    detailsPromptVersion: provenance.promptVersion,
    detailsRunId: provenance.runId,
  };
}

/**
 * The catalog lists one course per language, its own: any other on it, such as an exam's writing or
 * grammar, is prep people learning the language didn't ask for. A whole exam's course stays listed.
 */
async function findListedAs({
  course,
  generated,
}: {
  course: DetailsCourse;
  generated: GeneratedDetails | null;
}): Promise<string | null> {
  const targetLanguage = course.targetLanguage ?? generated?.data.foreignLanguage;
  const isLibrary = course.organization?.slug === AI_ORG_SLUG;

  if (!generated || !targetLanguage || !isLibrary || course.format === "exam") {
    return null;
  }

  const { id } = await findOrCreateLanguageCourse({
    language: course.language,
    provenance: generated.provenance,
    targetLanguage,
  });

  return id === course.id ? null : id;
}

type GeneratedDetails = { data: CourseDetails; provenance: LibraryProvenance };

async function saveMissingDetails({
  course,
  generated,
  missing,
}: {
  course: DetailsCourse;
  generated: GeneratedDetails | null;
  missing: MissingDetails;
}): Promise<void> {
  const details = generated?.data ?? null;
  const categories = missing.categories ? getCategories({ course, details }) : [];
  const listedAsId = missing.categories ? await findListedAs({ course, generated }) : null;

  await db.transaction(async (tx) => {
    foundRow(
      await tx
        .update(tables.courses)
        .set({
          ...(listedAsId && { listedAsId }),
          ...(missing.description && details && { description: details.description }),
          ...(missing.landingPage && details && { landingPage: details.landingPage }),
          ...(missing.landingPage && generated && toDetailsProvenanceData(generated.provenance)),
          updatedAt: new Date(),
        })
        .where(eq(tables.courses.id, course.id))
        .returning({ id: tables.courses.id }),
    );

    if (categories.length > 0) {
      await tx
        .insert(tables.courseCategories)
        .values(categories.map((category) => ({ category, courseId: course.id })))
        .onConflictDoNothing();
    }
  });

  revalidateCourseContent([getCourseCacheTag(course.id), COURSE_LIST_CACHE_TAG]);
}

/** Internal workflow bridge, not an app authorization boundary. */
export async function writeCourseDetails({
  analytics,
  courseId,
}: {
  analytics?: DetailsAnalytics;
  courseId: string;
}): Promise<"skipped" | "written"> {
  const course = await findCourse(courseId);

  const chapters = course ? await listPromptChapters(course) : [];

  if (!course || course.visibility !== "public" || chapters.length === 0) {
    return "skipped";
  }

  const missing = findMissingDetails(course);

  if (!missing.categories && !missing.description && !missing.landingPage) {
    return "skipped";
  }

  const generated = needsModel({ course, missing })
    ? await generateCourseDetails({
        analytics,
        chapters,
        country: course.country,
        courseTitle: course.title,
        language: course.language,
        practitioner: course.audience === "practitioner",
        targetLanguage: course.targetLanguage,
      })
    : null;

  await saveMissingDetails({ course, generated, missing });

  return "written";
}
