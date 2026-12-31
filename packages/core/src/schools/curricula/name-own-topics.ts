import "server-only";
import { TOPICS_A_CALL, type TopicToName, nameTopics } from "@zoonk/ai/tasks/schools/name-topics";
import { sql, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { askAboutContent } from "../ai/ask-about-content";
import { finishSchoolWork, takeDueSchoolWork } from "../due/school-due";

const KIND = "nameTopics";
const MOST_AT_ONCE = 20;
/** After this, a topic no model could name keeps its own words. */
const MOST_TRIES = 3;

export type TopicBatch = { frameworkId: string; itemIds: string[]; schoolId: string };

const unnamedOf = (frameworkId: string) =>
  ({ frameworkId, isTeachable: true, shortTitle: { isNull: true } }) as const;

/** What one call names each, neighbors together: a school's own curriculum, in its order. */
export async function takeTopicsToName(now: Date): Promise<TopicBatch[]> {
  const taken = await takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });

  const batches = await Promise.all(
    taken.map(({ rowId: frameworkId, schoolId, tries }) =>
      workInSchool(schoolId, async ({ db }) => {
        const items =
          tries > MOST_TRIES
            ? []
            : await db.query.curriculumItems.findMany({
                columns: { id: true },
                orderBy: { position: "asc" },
                where: unnamedOf(frameworkId),
              });

        if (items.length === 0) {
          await finishSchoolWork(db, { kind: KIND, rowId: frameworkId });
        }

        return chunk(items, TOPICS_A_CALL).map((some) => ({
          frameworkId,
          itemIds: some.map(({ id }) => id),
          schoolId,
        }));
      }),
    ),
  );

  return batches.flatMap((some) => some ?? []);
}

/** The ones of a batch still without a name, as a step that runs again finds them. */
async function readBatch(db: SchoolsDb, { frameworkId, itemIds }: TopicBatch) {
  const items = await db.query.curriculumItems.findMany({
    columns: { gradeKeys: true, id: true, subjectKeys: true, text: true },
    orderBy: { position: "asc" },
    where: { ...unnamedOf(frameworkId), id: { in: itemIds } },
    with: { framework: { columns: { language: true } }, parent: { columns: { text: true } } },
  });

  return items.map(({ framework, gradeKeys, id, parent, subjectKeys, text }) => ({
    id,
    language: framework.language,
    topic: {
      grades: gradeKeys.join(", "),
      heading: parent?.text ?? null,
      subject: subjectKeys.join(", "),
      text,
    } satisfies TopicToName,
  }));
}

/**
 * A short name and a picture for some topics a school brought, in one call. A title its list already had stays, and so
 * do its own words where the model can't be asked or skipped one.
 */
export async function nameOwnTopics(batch: TopicBatch): Promise<void> {
  const { frameworkId, schoolId } = batch;
  const found = (await workInSchool(schoolId, ({ db }) => readBatch(db, batch))) ?? [];
  const [first] = found;

  if (!first) {
    return;
  }

  const answer = await askAboutContent({
    ask: () =>
      nameTopics({
        analytics: { contentScope: "personal" },
        language: first.language,
        topics: found.map(({ topic }) => topic),
      }),
    schoolId,
  });

  const names = found.flatMap(({ id }, index) => {
    const named = answer?.data[index];
    return named ? [{ id, name: named.name, picture: named.picture }] : [];
  });

  await workInSchool(schoolId, async ({ db }) => {
    if (names.length > 0) {
      await db.execute(sql`
        UPDATE curriculum_items AS item
        SET short_title = next.name, picture = next.picture, updated_at = now()
        FROM jsonb_to_recordset(${JSON.stringify(names)}::jsonb) AS next(id uuid, name text, picture text)
        WHERE item.id = next.id AND item.framework_id = ${frameworkId}::uuid AND item.short_title IS NULL
        RETURNING item.id`);
    }

    const { curriculumItems: item } = tables;

    const left = await db.$count(
      item,
      sql`${item.frameworkId} = ${frameworkId}::uuid AND ${item.isTeachable} AND ${item.shortTitle} IS NULL`,
    );

    // Without a model to ask, nobody owes it anymore.
    if (left === 0 || !answer) {
      await finishSchoolWork(db, { kind: KIND, rowId: frameworkId });
    }
  });
}
