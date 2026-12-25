import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { trackedAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { readAnswerStatus } from "@zoonk/core/lesson-questions/answer-status";
import { type Filter, db, desc, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";
import { lessonQuestionReviewInclude } from "./_utils/lesson-question-review-include";

async function cachedListLessonQuestions(
  limit: number,
  offset: number,
  includeExcluded: boolean,
  search?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = {
    ...getLessonQuestionSearchWhere({ search }),
    ...(includeExcluded ? {} : { thread: { user: trackedAnalyticsUserWhere } }),
  } satisfies Filter<"lessonQuestions">;

  const [questions, total] = await Promise.all([
    db.query.lessonQuestions.findMany({
      ...lessonQuestionReviewInclude,
      columns: { contextSnapshot: false },
      limit,
      offset,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where,
    }),
    db.$count(tables.lessonQuestions, matchingAny(matching.lessonQuestions, where)),
  ]);

  const now = new Date();

  return {
    questions: questions.map((question) => ({
      ...question,
      status: readAnswerStatus({ now, question }),
    })),
    total,
  };
}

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

function getLessonQuestionSearchWhere({ search }: { search?: string }) {
  if (!search) {
    return {} satisfies Filter<"lessonQuestions">;
  }

  const containsSearch = { ilike: `%${escapeLike(search)}%` };
  const titleContainsSearch = { like: `%${escapeLike(normalizeString(search))}%` };

  return {
    OR: [
      { question: containsSearch },
      { answer: containsSearch },
      { thread: { user: { name: containsSearch } } },
      { thread: { user: { email: containsSearch } } },
      { thread: { user: { username: containsSearch } } },
      { thread: { libraryLesson: { normalizedTitle: titleContainsSearch } } },
      { thread: { chapter: { normalizedTitle: titleContainsSearch } } },
      { thread: { chapter: { homeCourse: { normalizedTitle: titleContainsSearch } } } },
      { goal: { title: containsSearch } },
      { thread: { libraryLesson: { homeChapter: { normalizedTitle: titleContainsSearch } } } },
      {
        thread: {
          libraryLesson: { homeChapter: { homeCourse: { normalizedTitle: titleContainsSearch } } },
        },
      },
    ],
  } satisfies Filter<"lessonQuestions">;
}

export type ListedLessonQuestion = Awaited<
  ReturnType<typeof listLessonQuestions>
>["questions"][number];
