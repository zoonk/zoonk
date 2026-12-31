import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { holdOwnTopic, ownTopicSchema } from "../library/own-topics";
import { toJson } from "../work/to-json";
import { clearOwnPlan, readOwnPlan } from "./own-plan";
import {
  aboutPlan,
  gradeKeySchema,
  holdHours,
  holdSession,
  lockPlan,
  meetsAt,
  onPlan,
  placeSchema,
  readPlannedClass,
} from "./plan-place";
import { seePlan } from "./see-plan";

const MOST_WORDS = 5000;

/**
 * Plans a class on a topic in its teacher's own words, for what no curriculum has, or a school without ours. A time
 * that already has another plan is refused, and planning the same again changes nothing.
 */
export const planOwnTopic = defineSchoolChange({
  area: "teaching",
  input: placeSchema.extend({
    classSubjectId: uuidSchema(),
    gradeKey: gradeKeySchema,
    title: ownTopicSchema,
  }),
  name: "planOwnTopic",
  output: z.object({ sessionId: uuidSchema() }),
  run: async ({ actor, db, school }, { classSubjectId, day, gradeKey, slot, title }) => {
    await holdHours(db, classSubjectId);
    const { classDays, gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });
    const grades = gradeKey === null ? gradeKeys : [gradeKey];

    if (
      !meetsAt({ classDays, meets: subject.meets, place: { day, slot } }) ||
      !grades.every((key) => gradeKeys.includes(key))
    ) {
      return refuse("notThere");
    }

    const itemId = await holdOwnTopic({
      db,
      gradeKeys: grades,
      language: classDays.rules.languages[0] ?? "en",
      schoolId: school.id,
      subjectKey: subject.subjectKey,
      title,
    });

    const row = await holdSession({ classSubjectId, db, gradeKey, place: { day, slot } });

    if (row.itemIds.includes(itemId) && row.state !== "taught") {
      return { after: { title }, before: null, output: { sessionId: row.id } };
    }

    if (row.state === "taught" || row.itemIds.length > 0) {
      return refuse("taken");
    }

    foundRow(
      await db
        .update(tables.classSessions)
        .set({
          itemIds: [itemId],
          ownPlan: toJson(clearOwnPlan(readOwnPlan(row.ownPlan))),
          planId: null,
          plannedById: actor.personId,
          review: null,
          seenPlanId: null,
          state: "planned",
        })
        .where(eq(tables.classSessions.id, row.id))
        .returning({ id: tables.classSessions.id }),
    );

    return { after: { title }, before: null, output: { sessionId: row.id } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** The teacher's own plan, written out, for a class with none of ours. */
export const writePlanWords = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({
    /** What the page showed: words written over a newer copy are asked about, never saved over it. */
    revision: z.int().min(0),
    words: z.string().trim().max(MOST_WORDS),
  }),
  name: "writePlanWords",
  output: z.object({ revision: z.int() }),
  run: async ({ db }, { revision, sessionId, words }) => {
    const own = readOwnPlan((await lockPlan(db, sessionId)).ownPlan);

    if (own.revision !== revision) {
      return refuse("changedElsewhere");
    }

    const next = { ...own, revision: revision + 1, words };

    foundRow(
      await db
        .update(tables.classSessions)
        .set({ ownPlan: toJson(next) })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    return { after: { words }, before: { words: own.words }, output: { revision: next.revision } };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});
