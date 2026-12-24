import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { forgetWhatHistorySays } from "./forget-history";
import { deleteSchoolFiles } from "./school-files";

const BATCH = 200;

export type WhoseWork = {
  /** Only from school years that ended before it. Null for all of theirs. */
  endedBefore: Date | null;
  heldIds: readonly string[];
  /** Null for everyone. */
  personIds: readonly string[] | null;
  schoolId: string;
};

type Found = { files: string[]; id: string };

/** Work that still has anything a student wrote, said or sent, or that was said back. */
function findWork(db: SchoolsDb, { endedBefore, heldIds, personIds, schoolId }: WhoseWork) {
  return db.$queryRaw<Found[]>`
    SELECT works.id, works.file_urls AS files FROM works
    JOIN school_classes ON school_classes.id = works.class_id
    JOIN school_years ON school_years.id = school_classes.year_id
    WHERE works.school_id = ${schoolId}::uuid
      AND (${endedBefore}::date IS NULL OR school_years.ends_on < ${endedBefore}::date)
      AND (${personIds === null} OR works.person_id = ANY(${[...(personIds ?? [])]}::uuid[]))
      AND NOT (works.person_id = ANY(${[...heldIds]}::uuid[]))
      AND (
        COALESCE(works.words, works.conversation, works.reply) IS NOT NULL
        OR COALESCE(works.first_read, works.place) IS NOT NULL OR cardinality(works.file_urls) > 0
        OR EXISTS (
          SELECT 1 FROM work_answers WHERE work_answers.work_id = works.id
            AND (work_answers.words IS NOT NULL OR COALESCE(work_answers.answer, work_answers.question) IS NOT NULL)
        )
      )
    ORDER BY works.id LIMIT ${BATCH}`;
}

/** Whether each answer was right stays, since a grade is made of it. */
async function emptyWork(db: SchoolsDb, ids: readonly string[]): Promise<void> {
  await db.$executeRaw`
    UPDATE work_answers SET words = NULL, answer = NULL, question = NULL
    WHERE work_id = ANY(${[...ids]}::uuid[])`;

  await db.$executeRaw`
    UPDATE works SET words = NULL, conversation = NULL, reply = NULL, first_read = NULL, place = NULL,
      file_urls = '{}'
    WHERE id = ANY(${[...ids]}::uuid[])`;
}

/**
 * Forgets what students wrote, said and sent, and leaves how it went. Files go before the rows that name
 * them, so one that couldn't be deleted is found again. What was asked is the school's and stays.
 */
export async function forgetWork(whose: WhoseWork): Promise<number> {
  const { endedBefore, heldIds, personIds, schoolId } = whose;
  let count = 0;
  let found: Found[];

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each batch is what the one before left.
    found = (await workInSchool(schoolId, ({ db }) => findWork(db, whose))) ?? [];
    const ids = found.map(({ id }) => id);

    // oxlint-disable-next-line no-await-in-loop -- Its files first.
    await deleteSchoolFiles({ paths: found.flatMap(({ files }) => files), schoolId });
    // oxlint-disable-next-line no-await-in-loop -- Then the rows.
    await workInSchool(schoolId, ({ db }) => emptyWork(db, ids));
    count += ids.length;
  } while (found.length === BATCH);

  await forgetWhatHistorySays({
    areas: ["learning", "work"],
    before: endedBefore ?? undefined,
    heldIds,
    personIds: personIds ?? undefined,
    schoolId,
  });

  return count;
}
