import "server-only";
import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isLawIn } from "../../requirements/laws-here";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { lockKeptTraining } from "../trainings/lock-training";
import { putAwayNames } from "../trainings/put-away";
import { followLaw } from "./_utils/follow-law";
import { putLawOnList } from "./_utils/put-law-on-list";
import { getWayHere } from "./_utils/way-taught";
import { readPlaceCode, toReader } from "./law-reader";

const MAX_PLACE = 6;

/** Null: they don't know yet, so no date is set. */
const scheduleSchema = z.string().nullable();

function hasSchedule({ schedules = [] }: LawCard, schedule: string | null): boolean {
  return schedule === null || schedules.some(({ id }) => id === schedule);
}

/**
 * Puts a law on the company's list, by its own word: which of the law's schedules is its own, or that it doesn't know
 * yet. One that's there already stays as it is, and one it took off comes back.
 */
export const addLaw = defineTeamsChange({
  input: z.strictObject({
    cardId: z.string(),
    /** The draft whose page led here, which goes while it's only names. */
    insteadOf: uuidSchema().optional(),
    /** Where it's for, when that isn't where the company is. */
    place: z.string().max(MAX_PLACE).optional(),
    schedule: scheduleSchema.default(null),
  }),
  name: "addLaw",
  needs: "runs",
  output: z.object({ id: uuidSchema(), isReady: z.boolean(), isTaughtHere: z.boolean() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { cardId, insteadOf, place, schedule }) => {
    const card = findLawCard(cardId);

    if (!card || !hasSchedule(card, schedule) || (place && !isLawIn(card, readPlaceCode(place)))) {
      return notThere();
    }

    const { company, isNew, ours, training } = await putLawOnList(
      { db, tx },
      { card, place, schedule },
    );

    if (insteadOf) {
      const { organizationId, personId, userId } = actor;
      await putAwayNames(tx, { now, organizationId, personId, trainingId: insteadOf, userId });
    }

    return {
      aboutId: training.id,
      after: { cardId, schedule },
      before: null,
      isRepeat: !isNew,
      output: {
        id: training.id,
        isReady: training.state === "ready",
        isTaughtHere:
          getWayHere(card, { ours, reader: toReader(company, { card, training }) }) === "here",
      },
    };
  },
  tool: false,
});

export const changeLawSchedule = defineTeamsChange({
  input: z.strictObject({ schedule: scheduleSchema, trainingId: uuidSchema() }),
  name: "changeLawSchedule",
  needs: "runs",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { schedule, trainingId }) => {
    const { organizationId, userId } = actor;
    const training = await lockKeptTraining(tx, { organizationId, trainingId });
    const card = training.cardId ? findLawCard(training.cardId) : null;

    if (!card || !hasSchedule(card, schedule)) {
      return notThere();
    }

    if (training.lawSchedule === schedule) {
      return refuse("already");
    }

    await db
      .update(tables.teamsTrainings)
      .set({ lawSchedule: schedule })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await followLaw(tx, { now, organizationId, trainingId, userId });

    return {
      aboutId: trainingId,
      after: { cardId: card.id, schedule },
      before: { schedule: training.lawSchedule },
      output: { trainingId },
    };
  },
  tool: false,
});
