import "server-only";
import { listExamPageLessons } from "../exams/page/get-exam-page";
import { inSessionReadingScript } from "../language/reading-script/_utils/learner-script";
import { type PublicFirstScreen } from "../library/lessons/_utils/public-first-screen";
import { getStoredPublicLessons } from "../library/lessons/get-public-library-lesson";
import { getCatalogChapterPlacement } from "./_utils/catalog-chapter";
import { getCatalogCourse } from "./_utils/catalog-course";

type FirstChoiceScreen = Extract<PublicFirstScreen, { kind: "choice" }>;

type TryLessonCandidate = { chapterTitle: string; lessonId: string; number: number };

export type TryLessonPick = TryLessonCandidate & { screen: FirstChoiceScreen };

type OutlineChapter = { lessons: readonly { id: string }[]; title: string };

const CANDIDATES = 8;

/**
 * A lesson that opens with a guess, else one that opens with a question, among the first lessons of
 * `chapters` in order. Their read is cached, so a page can look before it decides to show one.
 */
async function pickTryLesson(chapters: readonly OutlineChapter[]): Promise<TryLessonPick | null> {
  const candidates = chapters
    .flatMap((chapter) =>
      chapter.lessons.map((lesson, index) => ({
        chapterTitle: chapter.title,
        lessonId: lesson.id,
        number: index + 1,
      })),
    )
    .slice(0, CANDIDATES);

  const lessons = await getStoredPublicLessons(candidates.map(({ lessonId }) => lessonId));

  const questions = candidates.flatMap((candidate) => {
    const screen = lessons.get(candidate.lessonId)?.firstScreen;
    return screen?.kind === "choice" ? [{ ...candidate, screen }] : [];
  });

  return questions.find((item) => item.screen.guess) ?? questions[0] ?? null;
}

export async function getCourseTryLesson({ courseId }: { courseId: string }) {
  const catalog = await getCatalogCourse(courseId);

  if (!catalog) {
    return null;
  }

  // An exam's page has no chapters: its lessons are the ones its plans open each subject with.
  const chapters =
    catalog.course.format === "exam"
      ? (await listExamPageLessons(catalog.course)).map((lesson) => ({
          lessons: [lesson],
          title: lesson.chapterTitle,
        }))
      : catalog.placements.map((placement) => placement.chapter);

  return inSessionReadingScript(await pickTryLesson(chapters), catalog.course.targetLanguage);
}

export async function getChapterTryLesson(input: { chapterId: string; courseId?: string }) {
  const found = await getCatalogChapterPlacement(input);

  return (
    found &&
    inSessionReadingScript(
      await pickTryLesson([found.chapter]),
      found.chapter.targetLanguage ?? found.course.targetLanguage,
    )
  );
}
