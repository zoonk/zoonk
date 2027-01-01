import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type Deleting, deleteBatch } from "./delete-batch";
import { forgetWhatHistorySays } from "./forget-history";
import { deleteSchoolFiles } from "./school-files";

const BATCH = 200;

type WhoseWork = Deleting & {
  /** Only from school years that ended before it. Null for all of theirs. */
  endedBefore: Date | null;
  /** Null for everyone. */
  personIds: readonly string[] | null;
};

type Found = { files: string[]; id: string };

/** What a saved answer says in words. The rest of it is how they answered, which what they know is worked out from. */
const IN_WORDS = ["explanation", "picture"];

/** Work that still has anything a student wrote, said or sent, or that was said back. */
function findWork(
  db: SchoolsDb,
  { endedBefore, heldIds, personIds, schoolId }: WhoseWork & { heldIds: readonly string[] },
) {
  return db
    .execute<Found>(sql`
    SELECT works.id, works.file_urls AS files FROM works
    JOIN school_classes ON school_classes.id = works.class_id
    JOIN school_years ON school_years.id = school_classes.year_id
    WHERE works.school_id = ${schoolId}::uuid
      AND (${endedBefore}::date IS NULL OR school_years.ends_on < ${endedBefore}::date)
      AND (${personIds === null} OR works.person_id = ANY(${sql.param([...(personIds ?? [])])}::uuid[]))
      AND NOT (works.person_id = ANY(${sql.param([...heldIds])}::uuid[]))
      AND (
        COALESCE(works.words, works.conversation, works.reply) IS NOT NULL
        OR COALESCE(works.first_read, works.place) IS NOT NULL OR cardinality(works.file_urls) > 0
        OR jsonb_path_exists(works.decision, '$.points[*] ? (@.reason != "")')
        OR EXISTS (
          SELECT 1 FROM work_answers AS given WHERE given.work_id = works.id
            AND (given.question IS NOT NULL OR given.answer ?| ${sql.param(IN_WORDS)}::text[]
              OR COALESCE(given.words, given.answer ->> 'given', given.answer ->> 'picked') IS NOT NULL)
        )
      )
    ORDER BY works.id LIMIT ${BATCH}`)
    .then(({ rows }) => rows);
}

/** Whether each answer was right, how it was given and what level each point got stay, since they're how it went. */
async function emptyWork(db: SchoolsDb, ids: readonly string[]): Promise<void> {
  await db.execute(sql`
    UPDATE work_answers SET words = NULL, question = NULL,
      answer = (answer - ${sql.param(IN_WORDS)}::text[]) || '{"given": null, "picked": null}'
    WHERE work_id = ANY(${sql.param([...ids])}::uuid[])`);

  await db.execute(sql`
    UPDATE works SET words = NULL, conversation = NULL, reply = NULL, first_read = NULL, place = NULL,
      file_urls = '{}',
      decision = CASE WHEN decision -> 'points' IS NULL THEN decision ELSE jsonb_set(decision, '{points}', (
        SELECT COALESCE(jsonb_agg(point || '{"reason": "", "span": null}'), '[]')
        FROM jsonb_array_elements(decision -> 'points') AS point
      )) END
    WHERE id = ANY(${sql.param([...ids])}::uuid[])`);
}

async function forgetBatch({
  db,
  ...whose
}: WhoseWork & { db: SchoolsDb; heldIds: readonly string[] }): Promise<number> {
  const found = await findWork(db, whose);

  await deleteSchoolFiles({ paths: found.flatMap(({ files }) => files), schoolId: whose.schoolId });

  await emptyWork(
    db,
    found.map(({ id }) => id),
  );

  return found.length;
}

/**
 * Forgets what students wrote, said and sent, and leaves how it went. Files go before the rows that name
 * them, so one that couldn't be deleted is found again. What was asked is the school's and stays.
 */
export async function forgetWork(whose: WhoseWork): Promise<number> {
  const { endedBefore, personIds, ...deleting } = whose;
  let count = 0;
  let found: number;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each batch is what the one before left.
    found = (await deleteBatch(deleting, (batch) => forgetBatch({ ...whose, ...batch }))) ?? 0;
    count += found;
  } while (found === BATCH);

  await forgetWhatHistorySays({
    areas: ["learning", "work"],
    endedBefore: endedBefore ?? undefined,
    personIds: personIds ?? undefined,
    ...deleting,
  });

  return count;
}
