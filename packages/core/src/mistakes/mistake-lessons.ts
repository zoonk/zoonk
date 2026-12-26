import "server-only";
import { type Lesson, db, sql } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { SECOND_TAKE_KEY_WHERE } from "../library/second-takes/second-take-identity";
import { CAPSULE_LEDGER_KIND } from "../milestones/award-milestones";
import { getMistakeOwner, loadMistakeOwners } from "./_utils/mistake-owners";
import { teachingLessonsFor } from "./_utils/teaching-lessons";
import { readMistakeReplay } from "./mistake-replay";

export type MistakeLesson = { id: string; title: string };

type MistakeWithPlace = {
  id: string;
  item?: { skillId: string } | null;
  skillId: string | null;
  snapshot: unknown;
  step: { lessonId: string } | null;
};

export function getMistakeLessonPlace({ id, item, skillId, snapshot, step }: MistakeWithPlace) {
  const replay = readMistakeReplay(snapshot);

  return {
    id,
    lessonId: step?.lessonId ?? (replay?.kind === "lesson" ? replay.lesson.lessonId : null),
    skillId:
      skillId ??
      item?.skillId ??
      (replay?.kind === "item" ? replay.item.skillId : replay?.lesson.step.skillId) ??
      null,
  };
}

function lessonPreference({
  finished,
  lesson,
}: {
  finished: ReadonlySet<string>;
  lesson: Pick<Lesson, "contentStatus" | "id">;
}): number {
  if (finished.has(lesson.id)) {
    return 0;
  }

  return lesson.contentStatus === "completed" ? 1 : 2;
}

function toTeachingKey({ skillId, ...owner }: { organizationId: string | null; skillId: string }) {
  return `${owner.organizationId ?? ""}:${skillId}`;
}

async function findNotebookTeachingLessons({
  skillIds,
  userId,
}: {
  skillIds: readonly string[];
  userId: string;
}): Promise<Map<string, MistakeLesson>> {
  if (skillIds.length === 0) {
    return new Map();
  }

  const rows = await db.query.lessonSkills.findMany({
    orderBy: { createdAt: "asc" },
    where: { lesson: teachingLessonsFor(userId), skillId: { in: [...skillIds] } },
    with: {
      lesson: { columns: { contentStatus: true, id: true, organizationId: true, title: true } },
    },
  });

  if (rows.length === 0) {
    return new Map();
  }

  const lessonIds = [...new Set(rows.map((row) => row.lessonId))];

  const completions = (
    await db.execute<{ lessonId: string }>(sql`
    SELECT DISTINCT content_ids->>'lessonId' AS "lessonId"
    FROM learning_events
    WHERE user_id = ${userId}::uuid
      AND kind IN ('lesson', 'review')
      AND lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND}
      AND ended_at IS NOT NULL
      AND content_ids->>'lessonId' = ANY(${sql.param(lessonIds)}::text[])`)
  ).rows;

  const finished = new Set(completions.map((row) => row.lessonId));

  const preferred = rows.toSorted(
    (left, right) =>
      lessonPreference({ finished, lesson: left.lesson }) -
      lessonPreference({ finished, lesson: right.lesson }),
  );

  const bySkill = new Map<string, MistakeLesson>();

  for (const { lesson, skillId } of preferred) {
    const key = toTeachingKey({ organizationId: lesson.organizationId, skillId });

    if (!bySkill.has(key)) {
      bySkill.set(key, { id: lesson.id, title: lesson.title });
    }
  }

  return bySkill;
}

/** Only accessible lessons qualify; absent entries have no accessible teaching lesson. */
export async function findMistakeLessons({
  places,
  userId,
}: {
  places: readonly ReturnType<typeof getMistakeLessonPlace>[];
  userId: string;
}): Promise<Map<string, MistakeLesson>> {
  // A snapshot-only lesson teaches a private skill identified by the original mistake.
  const skillIds = [
    ...new Set(places.flatMap(({ id, skillId }) => (skillId ? [skillId, id] : [id]))),
  ];

  const lessonIds = [...new Set(places.flatMap((place) => place.lessonId ?? []))];

  const [teaching, owners, lessons] = await Promise.all([
    findNotebookTeachingLessons({ skillIds, userId }),
    loadMistakeOwners({ mistakeIds: places.map((place) => place.id), userId }),
    lessonIds.length > 0
      ? db.query.lessons.findMany({
          columns: { id: true, title: true },
          where: {
            ...libraryRowsVisibleTo(userId),
            NOT: SECOND_TAKE_KEY_WHERE,
            id: { in: [...lessonIds] },
            setAsideAt: { isNull: true },
          },
        })
      : [],
  ]);

  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));

  return new Map(
    places.flatMap((mistake) => {
      const { organizationId } = getMistakeOwner(owners, mistake.id);
      const teaches = (skillId: string) => teaching.get(toTeachingKey({ organizationId, skillId }));

      const lesson =
        (mistake.lessonId && byId.get(mistake.lessonId)) ||
        (mistake.skillId && teaches(mistake.skillId)) ||
        teaches(mistake.id);

      return lesson ? [[mistake.id, lesson] as const] : [];
    }),
  );
}
