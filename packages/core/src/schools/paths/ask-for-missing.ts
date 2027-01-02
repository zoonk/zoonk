import "server-only";
import { foundRow } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { findFollowed } from "../classes/find-followed";
import { startWritingLessons } from "../due/start-due-work";
import { MOST_ASKED, askQuestions } from "../library/ask-questions";
import { keepAsked } from "../library/own-lessons";
import { getSharedItem } from "../library/shared-items";
import { defineSchoolTask } from "../phone/define-school-task";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { readClassToGive } from "../work/given-to";
import { pickStage } from "../work/old-enough";

/** What one thing of each student's own comes to in a large class. */
const MOST_MISSING = 60;

const idsSchema = z.array(uuidSchema()).max(MOST_ASKED);
const missingIdsSchema = z.array(uuidSchema()).max(MOST_MISSING);

/**
 * Asks for everyone's lessons of some official topics this class follows. It's what a path needs and nobody wrote, and
 * the plan's limits hold as they do for a class planned on a topic.
 */
export const askForLessons = defineSchoolChange({
  area: "work",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    gradeKey: z.string(),
    itemIds: idsSchema.min(1),
  }),
  load: ({ itemIds }) => Promise.all([...new Set(itemIds)].map((id) => getSharedItem(id))),
  name: "askForLessons",
  needsLessons: true,
  output: z.object({ added: z.int() }),
  run: async ({ actor, db, loaded, now, school, target }, { classSubjectId, gradeKey }) => {
    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });
    const { rules, schoolClass } = given;

    const subject = foundRow(
      await db.query.classSubjects.findFirst({ where: { id: classSubjectId } }),
    );

    const age = given.ageOf(gradeKey);
    const stage = age === null ? undefined : pickStage(age);
    const curriculum = findFollowed({ gradeKey, rules, subject });

    const items = loaded.flatMap((item) =>
      item?.isOffered && item.isShared && item.curriculum === curriculum ? [item] : [],
    );

    if (
      stage === undefined ||
      !schoolClass.gradeKeys.includes(gradeKey) ||
      items.length < loaded.length
    ) {
      return refuse("notThere");
    }

    const language = getTeachingLanguage(rules.languages);

    const added = await keepAsked({
      db,
      gradeKey,
      lessons: items.map(({ id: itemId, title }) => ({
        itemId,
        kind: "item",
        language,
        stage,
        title,
      })),
      madeById: actor.personId,
      now,
      subjectKey: subject.subjectKey,
    });

    return { after: { titles: items.map(({ title }) => title) }, before: null, output: { added } };
  },
  starts: () => startWritingLessons(),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const missingSchema = z.strictObject({
  asks: z
    .array(
      z.strictObject({
        /** How old the students are, for whom the questions are written. */
        age: z.int().min(0),
        classSubjectId: uuidSchema(),
        gradeKey: z.string(),
        /** The topics whose lesson isn't written (`FoundStop.itemId`). */
        itemIds: missingIdsSchema,
        /** The skills with too few questions. */
        skillIds: missingIdsSchema,
      }),
    )
    .min(1)
    .max(MOST_ASKED),
});

const askedSchema = z.object({});

/** Has what some paths are missing written, each thing for whoever needs it. */
export async function askForMissing({
  asks,
}: z.output<typeof missingSchema>): Promise<SchoolAnswer<z.output<typeof askedSchema>>> {
  const asked = await Promise.all(
    asks.flatMap(({ age, classSubjectId, gradeKey, itemIds, skillIds }) => [
      ...chunk(itemIds, MOST_ASKED).map((some) =>
        changeSchool(askForLessons, { classSubjectId, gradeKey, itemIds: some }),
      ),
      ...chunk(skillIds, MOST_ASKED).map((ids) =>
        changeSchool(askQuestions, { about: { classSubjectId }, age, ids }),
      ),
    ]),
  );

  const refused = asked.find(({ status }) => status !== "ready");
  return refused && refused.status !== "ready" ? refused : { data: {}, status: "ready" };
}

export const askForStops = defineSchoolTask({
  input: missingSchema,
  name: "askForStops",
  output: askedSchema,
  run: askForMissing,
});
