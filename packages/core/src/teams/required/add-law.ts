import "server-only";
import { type TeamsAssignment, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { inTurn } from "../../_utils/in-turn";
import { getClock } from "../../requirements/clocks";
import { isLawIn } from "../../requirements/laws-here";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { lockKeptTraining } from "../trainings/lock-training";
import { getWayHere } from "./_utils/way-taught";
import {
  type ReadLaw,
  findLaw,
  readPlaceCode,
  toPersonReader,
  toPlace,
  toPlaceCode,
  toReader,
} from "./law-reader";
import { findOurTrainings } from "./our-trainings";
import { toLawState, toLawTraining } from "./to-law-training";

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
    /** Where it's for, when that isn't where the company is. */
    place: z.string().max(MAX_PLACE).optional(),
    schedule: scheduleSchema.default(null),
  }),
  name: "addLaw",
  needs: "runs",
  output: z.object({ id: uuidSchema(), isReady: z.boolean(), isTaughtHere: z.boolean() }),
  reach: "company",
  run: async ({ db, tx }, { cardId, place: code, schedule }) => {
    const card = findLawCard(cardId);

    const [company, ours, known] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      findOurTrainings(tx),
      db.query.teamsTrainings.findFirst({ where: { cardId } }),
    ]);

    const own = toPlace(company);
    const place = code ? readPlaceCode(code) : own;

    if (!card || !hasSchedule(card, schedule) || (code && !isLawIn(card, place))) {
      return notThere();
    }

    const picked = {
      lawPlace: toPlaceCode(place) === toPlaceCode(own) ? null : toPlaceCode(place),
      lawSchedule: schedule,
    };

    if (known?.state === "retired") {
      await db
        .update(tables.teamsTrainings)
        .set({ ...picked, state: toLawState(card, known) })
        .where(eq(tables.teamsTrainings.id, known.id));
    }

    // Pressed twice, the second one finds the first's.
    const made = await db
      .insert(tables.teamsTrainings)
      .values([{ ...toLawTraining(card, { company, ours: ours.get(cardId), place }), ...picked }])
      .onConflictDoNothing()
      .returning();

    const training = foundRow(await db.query.teamsTrainings.findFirst({ where: { cardId } }));
    const isNew = made.length > 0 || known?.state === "retired";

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

/** How often a law asks it again of whoever got this giving. */
function countMonths({ lawGroup }: Pick<TeamsAssignment, "lawGroup">, law: ReadLaw): number | null {
  return getClock(law.card, toPersonReader(law, { lawGroup, leads: false })).everyMonths;
}

/** What follows the law moves to its new dates. A round the company set by itself stays, and so does every record. */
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

    const changed = { ...training, lawSchedule: schedule };

    await db
      .update(tables.teamsTrainings)
      .set({ lawSchedule: schedule })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const [company, given] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.query.teamsAssignments.findMany({
        where: { kind: "training", stoppedAt: { isNull: true }, trainingId },
      }),
    ]);

    const [before, after] = [training, changed].map((one) => findLaw(company, one));

    const byLaw = given.filter((one) => before && one.everyMonths === countMonths(one, before));

    // One after another, since two of them can hold the same people.
    await inTurn(byLaw, async (one) => {
      await db
        .update(tables.teamsAssignments)
        .set({ everyMonths: after ? countMonths(one, after) : null })
        .where(eq(tables.teamsAssignments.id, one.id));

      await giveOut(tx, { assignmentId: one.id, now, organizationId, userId });
    });

    return {
      aboutId: trainingId,
      after: { cardId: card.id, schedule },
      before: { schedule: training.lawSchedule },
      output: { trainingId },
    };
  },
  tool: false,
});
