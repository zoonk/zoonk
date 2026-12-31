import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";

const MOST_WORDS = 120;

/** The kind of item it is, which no curriculum has. */
export const OWN_TOPIC = "ownTopic";

/** What a class does in its teacher's own words, such as "Trip to the river". */
export const ownTopicSchema = z.string().trim().min(1).max(MOST_WORDS);

/** Where a school's own topics are kept. No class follows it, so it's in no list of curricula. */
const toListId = (schoolId: string) => `own-topics:${schoolId}`;

export function isOwnTopics(publisherId: string): boolean {
  return publisherId.startsWith("own-topics:");
}

async function holdList({
  db,
  language,
  schoolId,
}: {
  db: SchoolsDb;
  language: string;
  schoolId: string;
}): Promise<string> {
  const publisherId = toListId(schoolId);

  await db
    .insert(tables.curriculumFrameworks)
    .values({
      language,
      name: publisherId,
      publisher: publisherId,
      publisherId,
      textUse: "thisSchool",
      version: "1",
    })
    .onConflictDoNothing();

  const { id } = foundRow(
    await db.query.curriculumFrameworks.findFirst({
      columns: { id: true },
      where: { publisherId, schoolId },
    }),
  );

  return id;
}

/**
 * The topic behind a teacher's own words, made the first time a subject has it. Nothing suggests it to another
 * class: it's only what this one was planned with.
 */
export async function holdOwnTopic({
  db,
  gradeKeys,
  language,
  schoolId,
  subjectKey,
  title,
}: {
  db: SchoolsDb;
  gradeKeys: string[];
  language: string;
  schoolId: string;
  subjectKey: string;
  title: string;
}): Promise<string> {
  const frameworkId = await holdList({ db, language, schoolId });
  const publisherId = `${subjectKey}:${normalizeString(title)}`;

  await db
    .insert(tables.curriculumItems)
    .values({
      frameworkId,
      gradeKeys,
      isTeachable: false,
      kind: OWN_TOPIC,
      position: 0,
      publisherId,
      shortTitle: title,
      subjectKeys: [subjectKey],
      text: title,
    })
    .onConflictDoNothing();

  const { id } = foundRow(
    await db.query.curriculumItems.findFirst({
      columns: { id: true },
      where: { frameworkId, publisherId },
    }),
  );

  return id;
}
