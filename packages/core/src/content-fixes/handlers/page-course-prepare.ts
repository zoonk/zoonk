import { type TransactionClient, matching, tables } from "@zoonk/db";
import { allocateChapters, toPrepared } from "./company-outline-fields";
import { type Company, type CourseRow } from "./course-row";
import {
  type Original,
  answerProblem,
  findLessonProduct,
  findOriginal,
  languageProblem,
  roomProblem,
} from "./page-course";
import { type PageCourseFields } from "./page-course-fields";
import {
  type PageChapterFields,
  listPicked,
  pickProblem,
  toPageChapter,
  toPageLesson,
} from "./page-outline";

const COURSE_COVER = "book";

const listPickedIds = (chapters: readonly PageChapterFields[]) =>
  chapters.flatMap((chapter) => listPicked(chapter).map(({ id }) => id));

const NO_COVER =
  "cover: say what stands beside its title: picture, when its first one is a photo, or the name of an icon when it's a screenshot.";

/**
 * One name for the lesson, its chapter and its course, which people see as one thing: whoever
 * approves it reads only that one.
 */
function toOnlyChapter({ lessons: [lesson] = [], title }: PageCourseFields, original?: Original) {
  const { description, ...only } = toPageLesson({ screens: lesson?.screens, title });
  const [originalId] = original?.chapterIds ?? [];
  const [said] = original?.lessons ?? [];

  return {
    description,
    lessons: [{ ...only, description, ...(said && { originalId: said.id }) }],
    ...(originalId && { originalId }),
    title,
  };
}

/** What's wrong with how a course in another language names what it says, and what it leaves out. */
function readTranslation(
  chapters: readonly PageChapterFields[],
  { chapterIds, lessons }: Original,
): { isWhole: boolean; problem: string | null } {
  const said = chapters.flatMap((chapter) =>
    chapter.lessons.flatMap((lesson) => ("id" in lesson ? [] : [lesson])),
  );

  const picked = listPickedIds(chapters);
  const names = said.map(({ originalId }) => originalId);
  const parts = chapters.map(({ originalId }) => originalId);

  const unnamed = said.find(
    ({ originalId }) =>
      !lessons.some(({ id, translationId }) => id === originalId && !translationId),
  );

  const isNamed = parts.every((id) => id !== undefined && chapterIds.includes(id));

  if (unnamed) {
    return {
      isWhole: false,
      problem: `"${unnamed.title}": originalId names the lesson it says again, one that has none in this language yet.`,
    };
  }

  if (!isNamed || new Set(parts).size < parts.length || new Set(names).size < names.length) {
    return {
      isWhole: false,
      problem: "originalId: each chapter and lesson names a different one of the original's.",
    };
  }

  const others = picked.find((id) => !lessons.some(({ translationId }) => translationId === id));

  return {
    isWhole: lessons.every(({ id, translationId }) => translationId ?? names.includes(id)),
    problem: others ? `Lesson ${others} isn't one of the original's in this language.` : null,
  };
}

async function isWholeCourse(
  db: TransactionClient,
  chapters: readonly PageChapterFields[],
): Promise<boolean> {
  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  const picked = listPickedIds(chapters);

  const unwritten =
    picked.length > 0
      ? await db.$count(
          tables.lessons,
          matching.lessons({ contentStatus: { ne: "completed" }, id: { in: picked } }),
        )
      : 0;

  return (
    lessons.length > 1 &&
    unwritten === 0 &&
    lessons.every((lesson) => "id" in lesson || lesson.screens !== undefined)
  );
}

/** What's wrong with it before anyone looks at what it says again, or at its product. */
async function courseProblem(
  db: TransactionClient,
  { chapters = [], cover, language, lessons = [], originalId, problemId }: PageCourseFields,
  { allocated, organizationId }: Company,
): Promise<string | null> {
  const picked = listPickedIds(chapters);
  const written = [...lessons, ...chapters.flatMap((chapter) => chapter.lessons)];
  const adds = originalId ? 0 : written.length - picked.length;

  // First, since it also makes two of one language approved at once wait for each other.
  const room = allocated ? await roomProblem(db, { adds, organizationId }) : null;

  return (
    room ??
    (await languageProblem(db, { language, organizationId })) ??
    (problemId ? await answerProblem(db, { language, problemId }) : null) ??
    (await pickProblem(db, { language, lessonIds: picked, organizationId })) ??
    (originalId || cover || lessons.length === 0 ? null : NO_COVER)
  );
}

/** The course it says again, with whether all of that one is said once it's there. */
async function resolveOriginal(
  db: TransactionClient,
  { chapters, language, originalId }: PageCourseFields,
): Promise<{ isWhole: boolean; original?: Original } | { problem: string }> {
  if (!originalId) {
    return { isWhole: true };
  }

  const original = await findOriginal(db, { language, originalId });

  if ("problem" in original) {
    return original;
  }

  if (!chapters) {
    return original.lessons.length === 1
      ? { isWhole: true, original }
      : { problem: "chapters: that's a course, so send it in chapters too." };
  }

  const { isWhole, problem } = readTranslation(chapters, original);
  return problem ? { problem } : { isWhole, original };
}

/** A course someone makes by hand is published by hand, and one that isn't whole can't be yet. */
async function waitsForTeam(
  db: TransactionClient,
  { chapters, isWhole }: { chapters?: readonly PageChapterFields[]; isWhole: boolean },
  { scope }: Company,
): Promise<boolean> {
  const byHand = scope.kind === "company" && scope.byHand === true;
  return chapters !== undefined && (byHand || !isWhole || !(await isWholeCourse(db, chapters)));
}

export async function preparePageCourse(
  db: TransactionClient,
  fields: PageCourseFields,
  company: Company,
) {
  const problem = await courseProblem(db, fields, company);
  const said = problem ? { problem } : await resolveOriginal(db, fields);

  if ("problem" in said) {
    return said;
  }

  const { isWhole, original } = said;
  const { allocated, organizationId, scope } = company;
  const { kind, productId } = original ?? fields;
  const product = await findLessonProduct(db, { organizationId, productId });

  if ("problem" in product) {
    return product;
  }

  const { chapters: outline, cover, lessons: _lessons, ...course } = fields;
  const { language, line, originalId, title } = course;
  const waits = await waitsForTeam(db, { chapters: outline, isWhole }, company);
  const alone = toOnlyChapter(fields, original);

  return toPrepared(
    await allocateChapters(db, {
      allocated: allocated?.chapters,
      chapters: outline ? outline.map((chapter) => toPageChapter(chapter)) : [alone],
      readers: { language, page: kind, scope, targetLanguage: null, teamOnly: false },
    }),
    (chapters): CourseRow => ({
      ...course,
      chapters,
      ...(!originalId && { cover: cover ?? COURSE_COVER }),
      description: outline ? (line ?? title) : alone.description,
      kind,
      productId: product.id,
      ...(waits && { waits }),
    }),
  );
}
