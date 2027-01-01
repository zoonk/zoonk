import "server-only";
import { db } from "@zoonk/db";
import { listOpeningTopics, listUnorderedSkills } from "../library/curriculum/skill-lesson-order";
import { listReadingPlans, planOptions, planShared } from "./page-openings";

/**
 * Internal workflow bridge. The topics a new learner's plans open on from an exam's page whose
 * lessons have no order yet. A plan orders its own before it shows them, so a page that doesn't
 * would open on other lessons.
 */
export async function listExamTopicsToOrder(courseId: string): Promise<string[]> {
  const course = await db.query.courses.findFirst({
    columns: { landingPage: false },
    where: { id: courseId },
  });

  if (!course?.examId) {
    return [];
  }

  const readings = await listReadingPlans({ course, examId: course.examId });

  const plans = await Promise.all(
    readings.flatMap((reading) => [
      planShared(reading).then((plan) => [plan]),
      planOptions(reading),
    ]),
  );

  const goal = { kind: "exam" } as const;

  const topics = await Promise.all(
    plans
      .flat()
      .map(({ graph, lessons: items }) =>
        listUnorderedSkills({
          only: listOpeningTopics({ goal, items }),
          plan: { goal, graph, items, settings: {} },
        }),
      ),
  );

  return [...new Set(topics.flat())].toSorted();
}

export type ExamPageToOrder = { courseId: string; examId: string };

/** Internal workflow bridge. The exam pages people can open whose first topics have no order yet. */
export async function listExamPagesToOrder(): Promise<ExamPageToOrder[]> {
  const pages = await db.query.courses.findMany({
    columns: { examId: true, id: true },
    where: {
      examId: { isNotNull: true },
      isPublished: true,
      listedAsId: { isNull: true },
      visibility: "public",
    },
  });

  const owed: ExamPageToOrder[] = [];

  for (const { examId, id: courseId } of pages) {
    // oxlint-disable-next-line no-await-in-loop -- Each page plans a whole exam, so one at a time.
    if (examId && (await listExamTopicsToOrder(courseId)).length > 0) {
      owed.push({ courseId, examId });
    }
  }

  return owed;
}
