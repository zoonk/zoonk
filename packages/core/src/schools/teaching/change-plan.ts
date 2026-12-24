import "server-only";
import { type ClassSession, DbNull } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSharedPlan } from "../library/shared-items";
import { swapText } from "../library/store-unit";
import { toJson } from "../work/to-json";
import { type OwnClass, ownClassSchema, readOwnPlan, stepBack, stepOwnPlan } from "./own-plan";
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
  input: onPlan.extend({ ...seen, content: ownClassSchema, said: saidSchema }),
  name: "changeClassPlan",
  notOnPhone: "step",
  output: z.object({ revision: z.int() }),
  run: async ({ db }, { content, revision, said, sessionId }) => {
    const { ownPlan, planId } = await lockPlan(db, sessionId);
    const next = stepOwnPlan({ content, own: checkSeen({ ownPlan, revision }), planId, said });

    await db.classSession.update({ data: { ownPlan: toJson(next) }, where: { id: sessionId } });
    return { after: { said }, before: null, output: { revision: next.revision } };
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
  output: z.object({ revision: z.int() }),
  run: async ({ db }, { revision, sessionId }) => {
    const { ownPlan, planId } = await lockPlan(db, sessionId);
    const back = stepBack(checkSeen({ ownPlan, revision }));

    if (!back) {
      return refuse("notThere");
    }

    await db.classSession.update({
      data: { ownPlan: toJson(back.own), planId: back.planId ?? planId },
      where: { id: sessionId },
    });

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
  return corrects.reduce((value, swap) => swapText({ swap, value }) ?? value, own);
}

/**
 * Answers a newer version: takes it, or stays with what was planned, and isn't asked about it again. One
 * that only puts a mistake right keeps what the teacher changed; any other replaces it, and undo brings it back.
 */
export const answerNewerPlan = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({ ...seen, planId: uuidSchema(), take: z.boolean() }),
  load: ({ planId }) => getSharedPlan(planId),
  name: "answerNewerPlan",
  output: z.object({}),
  run: async ({ db, loaded }, { planId, revision, sessionId, take }) => {
    const row = await db.classSession.findUniqueOrThrow({ where: { id: sessionId } });

    // What was taught stays as it was, and a mistake in it can still be read and put away.
    if (!loaded || !row.itemIds.some((id) => loaded.itemIds.includes(id))) {
      return refuse("notThere");
    }

    if (!take) {
      await db.classSession.update({ data: { seenPlanId: planId }, where: { id: sessionId } });
      return { after: { taken: false }, before: null, output: {} };
    }

    const { ownPlan, planId: before } = await lockPlan(db, sessionId);
    const own = checkSeen({ ownPlan, revision });

    const content =
      own.content && loaded.corrects.length > 0
        ? correctOwn({ corrects: loaded.corrects, own: own.content })
        : null;

    await db.classSession.update({
      data: {
        ownPlan:
          before === null
            ? DbNull
            : toJson(stepOwnPlan({ content, own, planId: before, said: null })),
        planId,
        seenPlanId: planId,
      },
      where: { id: sessionId },
    });

    return { after: { taken: true }, before: null, output: {} };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});
