import "server-only";
import { type ClassSession, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSharedPlan, listItemPlans } from "../library/shared-items";
import { swapText } from "../library/store-unit";
import { toJson } from "../work/to-json";
import { findNewer } from "./newer-plan";
import {
  type OwnClass,
  clearOwnPlan,
  moveLinks,
  moveOn,
  ownClassSchema,
  planLinksSchema,
  readOwnPlan,
  stepBack,
  stepOwnPlan,
  toOwnClass,
} from "./own-plan";
import { findPinnedPlan } from "./pin-plan";
import { aboutPlan, lockPlan, onPlan } from "./plan-place";
import { seePlan } from "./see-plan";

const MOST_SAID = 500;

/** What the page showed: a change made from an older one is asked about, never saved over it. */
const seen = { revision: z.int().min(0) };

function checkSeen({ ownPlan, revision }: Pick<ClassSession, "ownPlan"> & { revision: number }) {
  const own = readOwnPlan(ownPlan);
  return own.revision === revision ? own : refuse("changedElsewhere");
}

export const saidSchema = z.string().trim().min(1).max(MOST_SAID);

/** Saves the school's own copy. The shared plan stays as it is for everyone else. */
export const changeClassPlan = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({ ...seen, content: ownClassSchema, said: saidSchema.nullable() }),
  name: "changeClassPlan",
  needsLessons: true,
  output: z.object({ revision: z.int() }),
  run: async ({ actor, db }, { content, revision, said, sessionId }) => {
    const session = await lockPlan(db, sessionId);
    const own = checkSeen({ ownPlan: session.ownPlan, revision });
    const planId = await findPinnedPlan({ db, session });
    const next = stepOwnPlan({ byId: actor.personId, content, own, planId, said });

    foundRow(
      await db
        .update(tables.classSessions)
        .set({ ownPlan: toJson(next), planId, seenPlanId: session.seenPlanId ?? planId })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    return { after: { said }, before: null, output: { revision: next.revision } };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});

/** Puts the teacher's own links beside the steps, all of them at once: one that's left out is gone. */
export const changePlanLinks = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({ ...seen, links: planLinksSchema, planId: uuidSchema() }),
  load: ({ planId }) => getSharedPlan(planId),
  name: "changePlanLinks",
  output: z.object({ revision: z.int() }),
  run: async ({ actor, db, loaded }, { links, planId, revision, sessionId }) => {
    const { ownPlan, planId: planned } = await lockPlan(db, sessionId);
    const own = checkSeen({ ownPlan, revision });

    if (!loaded || planned !== planId) {
      return refuse("changedElsewhere");
    }

    const content = own.content ?? toOwnClass(loaded.content);

    if (links.some(({ step }) => step >= content.plan.steps.length)) {
      return refuse("notThere");
    }

    const next = stepOwnPlan({
      byId: actor.personId,
      content: { ...content, links },
      own,
      planId,
      said: null,
    });

    foundRow(
      await db
        .update(tables.classSessions)
        .set({ ownPlan: toJson(next) })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    return {
      after: { links: links.map(({ title }) => title) },
      before: { links: content.links.map(({ title }) => title) },
      output: { revision: next.revision },
    };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});

export const undoPlanChange = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend(seen),
  name: "undoPlanChange",
  needsLessons: true,
  output: z.object({ revision: z.int() }),
  run: async ({ db }, { revision, sessionId }) => {
    const { ownPlan, planId } = await lockPlan(db, sessionId);
    const back = stepBack(checkSeen({ ownPlan, revision }));

    if (!back) {
      return refuse("notThere");
    }

    foundRow(
      await db
        .update(tables.classSessions)
        .set({ ownPlan: toJson(back.own), planId: back.planId ?? planId })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    return {
      after: { said: back.own.said },
      before: null,
      output: { revision: back.own.revision },
    };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});

/** The teacher's own words with a mistake of ours put right in them. */
function correctOwn({
  corrects,
  own,
}: {
  corrects: readonly { from: string; to: string }[];
  own: OwnClass;
}): OwnClass {
  const corrected = corrects.reduce((value, swap) => swapText({ swap, value }) ?? value, own);
  return { ...corrected, links: own.links };
}

/** The version they answer, with every one there is of what it teaches. */
async function loadNewer({ planId }: { planId: string }) {
  const latest = await getSharedPlan(planId);
  const [itemId] = latest?.itemIds ?? [];
  return latest && itemId ? { latest, plans: await listItemPlans(itemId) } : null;
}

/** The newer class with the links its teacher had beside the last one. Null while there were none. */
function keepLinks({ newer, own }: { newer: OwnClass; own: OwnClass | null }): OwnClass | null {
  return own && own.links.length > 0
    ? {
        ...newer,
        links: moveLinks({ before: own.plan.steps, links: own.links, now: newer.plan.steps }),
      }
    : null;
}

/**
 * Answers a newer version: takes it, or stays with what was planned, and isn't asked about it again. One
 * that only puts a mistake right keeps what the teacher changed; any other replaces it but for their links, and
 * undo brings it back.
 */
export const answerNewerPlan = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({ ...seen, planId: uuidSchema(), take: z.boolean() }),
  load: loadNewer,
  name: "answerNewerPlan",
  needsLessons: true,
  output: z.object({}),
  run: async ({ db, loaded }, { planId, revision, sessionId, take }) => {
    const row = foundRow(await db.query.classSessions.findFirst({ where: { id: sessionId } }));

    // What was taught stays as it was, and a mistake in it can still be read and put away.
    if (!loaded || !row.itemIds.some((id) => loaded.latest.itemIds.includes(id))) {
      return refuse("notThere");
    }

    if (!take) {
      foundRow(
        await db
          .update(tables.classSessions)
          .set({ seenPlanId: planId })
          .where(eq(tables.classSessions.id, sessionId))
          .returning({ id: tables.classSessions.id }),
      );

      return { after: { taken: false }, before: null, output: {} };
    }

    const { ownPlan, planId: before, seenPlanId } = await lockPlan(db, sessionId);
    const own = checkSeen({ ownPlan, revision });
    const mine = loaded.plans.find(({ id }) => id === before) ?? null;

    // Every mistake put right since theirs, as the page told it, and not only the last version's.
    const { corrects = [] } = findNewer({ ...loaded, mine, seenPlanId }) ?? {};

    const content =
      own.content && corrects.length > 0
        ? correctOwn({ corrects, own: own.content })
        : keepLinks({ newer: toOwnClass(loaded.latest.content), own: own.content });

    foundRow(
      await db
        .update(tables.classSessions)
        .set({
          ownPlan: toJson(
            before === null
              ? moveOn(clearOwnPlan(own))
              : stepOwnPlan({ byId: null, content, own, planId: before, said: null }),
          ),
          planId,
          seenPlanId: planId,
        })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    return { after: { taken: true }, before: null, output: {} };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});
