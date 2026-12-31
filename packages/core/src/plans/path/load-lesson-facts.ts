import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { findLessonFinishes } from "../_utils/lesson-finishes";
import { type BuildPathInput } from "./build-path";
import { type ExistingPlanItem } from "./plan-items";
import { type PlannerLesson } from "./plan-units";
import { type SameTitleLinks, listSameTitleLessons } from "./repeated-lessons";

async function loadHeldLessons({
  client,
  lessonIds,
}: {
  client: TransactionClient;
  lessonIds: readonly string[];
}) {
  if (lessonIds.length === 0) {
    return new Set<string>();
  }

  const rows = await client.query.lessons.findMany({
    columns: { id: true },
    where: { id: { in: [...new Set(lessonIds)] }, setAsideAt: { isNotNull: true } },
  });

  return new Set(rows.map((lesson) => lesson.id));
}

async function loadSameTitleLinks({
  client,
  lessons,
}: {
  client: TransactionClient;
  lessons: Parameters<typeof listSameTitleLessons>[0];
}): Promise<SameTitleLinks> {
  const lessonIds = listSameTitleLessons(lessons);

  if (lessonIds.length === 0) {
    return new Map();
  }

  const rows = await client.query.lessons.findMany({
    columns: { id: true },
    where: { id: { in: lessonIds } },
    with: {
      homeChapter: { columns: { homeCourseId: true } },
      skills: { columns: { skillId: true } },
    },
  });

  return new Map(
    rows.map(({ homeChapter, id, skills }) => [
      id,
      [homeChapter?.homeCourseId ?? [], skills.map(({ skillId }) => skillId)].flat(),
    ]),
  );
}

/** What a path asks about the lessons it holds or could take in. */
export async function loadLessonFacts({
  client,
  items,
  lessons,
  planId,
}: {
  client: TransactionClient;
  items: readonly Pick<ExistingPlanItem, "lessonId" | "titleSnapshot">[];
  lessons: readonly Pick<PlannerLesson, "lessonId" | "title">[];
  planId: string;
}): Promise<Pick<BuildPathInput, "finishedLessons" | "heldLessonIds" | "sameTitleLinks">> {
  const planned = new Set(items.map((item) => item.lessonId));

  const [finishedLessons, heldLessonIds, sameTitleLinks] = await Promise.all([
    findLessonFinishes({
      lessonIds: lessons.flatMap(({ lessonId }) => (planned.has(lessonId) ? [] : [lessonId])),
      planId,
      tx: db,
    }),
    loadHeldLessons({
      client,
      lessonIds: [
        ...items.flatMap((item) => item.lessonId ?? []),
        ...lessons.map((lesson) => lesson.lessonId),
      ],
    }),
    loadSameTitleLinks({
      client,
      lessons: [
        ...items.flatMap(({ lessonId, titleSnapshot }) =>
          lessonId ? [{ lessonId, title: titleSnapshot }] : [],
        ),
        ...lessons,
      ],
    }),
  ]);

  return { finishedLessons, heldLessonIds, sameTitleLinks };
}
