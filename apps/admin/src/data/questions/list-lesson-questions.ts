import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { readAnswerStatus } from "@zoonk/core/lesson-questions/answer-status";
import { prisma } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { lessonQuestionReviewInclude } from "./_utils/lesson-question-review-include";

const cachedListLessonQuestions = cacheAdminData(
  async (limit: number, offset: number, includeExcluded: boolean, search?: string) => {
    const where = {
      AND: [
        getLessonQuestionSearchWhere({ search }),
        includeExcluded ? {} : { thread: { user: trackedAnalyticsUserWhere } },
      ],
    };

    const [questions, total] = await Promise.all([
      prisma.lessonQuestion.findMany({
        include: lessonQuestionReviewInclude,
        omit: { contextSnapshot: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: offset,
        take: limit,
        where,
      }),
      prisma.lessonQuestion.count({ where }),
    ]);

    const now = new Date();

    return {
      questions: questions.map((question) => ({
        ...question,
        status: readAnswerStatus({ now, question }),
      })),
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

function getLessonQuestionSearchWhere({ search }: { search?: string }) {
  if (!search) {
    return {};
  }

  const containsSearch = { contains: escapeLike(search), mode: "insensitive" as const };

  return {
    OR: [
      { question: containsSearch },
      { answer: containsSearch },
      { thread: { user: { name: containsSearch } } },
      { thread: { user: { email: containsSearch } } },
      { thread: { user: { username: containsSearch } } },
      { thread: { libraryLesson: { normalizedTitle: containsSearch } } },
      { thread: { chapter: { normalizedTitle: containsSearch } } },
      { goal: { title: containsSearch } },
      { thread: { libraryLesson: { homeChapter: { normalizedTitle: containsSearch } } } },
      {
        thread: {
          libraryLesson: { homeChapter: { homeCourse: { normalizedTitle: containsSearch } } },
        },
      },
    ],
  };
}

export type ListedLessonQuestion = Awaited<
  ReturnType<typeof listLessonQuestions>
>["questions"][number];
