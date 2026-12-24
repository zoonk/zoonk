import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { readAnswerStatus } from "@zoonk/core/lesson-questions/answer-status";
import { type Filter, countRows, likePattern, or, prisma } from "@zoonk/db";
import { reviewedQuestion, toReviewedQuestion } from "./_utils/question-review";

const cachedListLessonQuestions = cacheAdminData(
  async (limit: number, offset: number, includeExcluded: boolean, search?: string) => {
    const matching = prisma.orm.public.LessonQuestion.with(
      (questions) => search && questions.where(matchesSearch(search)),
    ).with(
      (questions) =>
        !includeExcluded &&
        questions.where((question) =>
          question.thread.some((thread) => thread.user.some(trackedAnalyticsUserWhere)),
        ),
    );

    const [rows, total] = await Promise.all([
      matching
        .orderBy([(question) => question.createdAt.desc(), (question) => question.id.desc()])
        .offset(offset)
        .limit(limit)
        .with(reviewedQuestion)
        .all(),
      countRows(matching),
    ]);

    const now = new Date();

    return {
      questions: rows.map((row) => {
        const question = toReviewedQuestion(row);
        return { ...question, status: readAnswerStatus({ now, question }) };
      }),
      total,
    };
  },
);

export async function listLessonQuestions({
  includeExcluded,
  limit,
  offset,
  search,
}: {
  includeExcluded: boolean;
  limit: number;
  offset: number;
  search?: string;
}) {
  return cachedListLessonQuestions(limit, offset, includeExcluded, search);
}

function matchesSearch(search: string): Filter<"LessonQuestion"> {
  const pattern = likePattern.contains(search);

  return (question) =>
    or(
      question.question.ilike(pattern),
      question.answer.ilike(pattern),
      question.goal.some((goal) => goal.title.ilike(pattern)),
      question.thread.some((thread) =>
        or(
          thread.user.some((user) =>
            or(user.name.ilike(pattern), user.email.ilike(pattern), user.username.ilike(pattern)),
          ),
          thread.chapter.some((chapter) => chapter.normalizedTitle.ilike(pattern)),
          thread.libraryLesson.some((lesson) =>
            or(
              lesson.normalizedTitle.ilike(pattern),
              lesson.homeChapter.some((chapter) =>
                or(
                  chapter.normalizedTitle.ilike(pattern),
                  chapter.homeCourse.some((course) => course.normalizedTitle.ilike(pattern)),
                ),
              ),
            ),
          ),
        ),
      ),
    );
}

export type ListedLessonQuestion = Awaited<
  ReturnType<typeof listLessonQuestions>
>["questions"][number];
