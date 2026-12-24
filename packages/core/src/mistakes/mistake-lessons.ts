import "server-only";
import { type Lesson, and, not, prisma, queryRows, related, sql } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { SECOND_TAKE_KEY_WHERE } from "../library/second-takes/second-take-identity";
import { getMistakeOwner, loadMistakeOwners } from "./_utils/mistake-owners";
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

  const visible = libraryRowsVisibleTo(userId);

  const rows = await prisma.orm.public.LessonSkill.where((tag, tools) =>
    and(
      tag.lesson.some((lesson) =>
        and(visible(lesson), not(SECOND_TAKE_KEY_WHERE(lesson, tools)), lesson.setAsideAt.isNull()),
      ),
      tag.skillId.in([...skillIds]),
    ),
  )
    .orderBy((tag) => tag.createdAt.asc())
    .select("lessonId", "skillId")
    .include("lesson", (lessons) =>
      lessons.select("contentStatus", "id", "organizationId", "title"),
    )
    .all();

  if (rows.length === 0) {
    return new Map();
  }

  const lessonIds = [...new Set(rows.map((row) => row.lessonId))];

  const completions = await queryRows(
    sql`
    SELECT DISTINCT content_ids->>'lessonId' AS "lessonId"
    FROM learning_events
    WHERE user_id = ${userId}::uuid
      AND kind IN ('lesson', 'review')
      AND ended_at IS NOT NULL
      AND content_ids->>'lessonId' = ANY(${lessonIds}::text[])`,
    { lessonId: "pg/text@1" },
  );

  const finished = new Set(completions.map((row) => row.lessonId));

  const preferred = rows
    .map((row) => ({ lesson: related(row.lesson), skillId: row.skillId }))
    .toSorted(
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
      ? prisma.orm.public.Lesson.where(libraryRowsVisibleTo(userId))
          .where((row, tools) =>
            and(
              not(SECOND_TAKE_KEY_WHERE(row, tools)),
              row.id.in(lessonIds),
              row.setAsideAt.isNull(),
            ),
          )
          .select("id", "title")
          .all()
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
