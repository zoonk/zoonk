import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { giveAndTell } from "../giving/give-and-tell";
import { GIVE_LOT } from "../work/give-lot";
import { readToday } from "./_utils/read-today";

const BY_NAME = [{ name: "asc" as const }, { id: "asc" as const }];

const MOST_GROUPS = 50;
/** More names than these are a number in the history. */
const NAMED = 3;

const personIdsSchema = z.array(uuidSchema()).max(GIVE_LOT).default([]);

const groupChangeSchema = z.strictObject({
  add: personIdsSchema,
  groupId: uuidSchema(),
  /** Whoever leads it from now on. Left out, nobody changes. */
  leads: z.array(uuidSchema()).max(GIVE_LOT).optional(),
  remove: personIdsSchema,
});

type GroupChange = z.output<typeof groupChangeSchema>;

function listComing({ add, leads = [] }: GroupChange): string[] {
  return [...new Set([...add, ...leads])];
}

function namesOf(rows: readonly { id: string; name: string }[], ids: readonly string[]): string[] {
  return rows.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
}

/** Every team somebody comes into and every one they go out of, as pairs of a team and a person. */
function listMoves(groups: readonly GroupChange[]) {
  return {
    coming: groups.flatMap((change) =>
      listComing(change).map((personId) => ({ groupId: change.groupId, personId })),
    ),
    going: groups.flatMap(({ groupId, remove }) =>
      remove.map((personId) => ({ groupId, personId })),
    ),
  };
}

/**
 * Who's in each team and who leads it. Whoever comes in gets what the team was given and they lack, and whoever goes
 * out keeps what they started. Leaving one team for another is one change, so what both give stays as it was.
 */
export const changeGroupPeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ groups: z.array(groupChangeSchema).min(1).max(MOST_GROUPS) }),
  name: "changeGroupPeople",
  needs: "runs",
  output: z.object({ people: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { groups }) => {
    const { coming, going } = listMoves(groups);
    const groupIds = [...new Set(groups.map(({ groupId }) => groupId))];
    const personIds = [...new Set([...coming, ...going].map(({ personId }) => personId))];

    if (personIds.length > GIVE_LOT) {
      return refuse("tooMany");
    }

    const [found, people, held, { today }] = await Promise.all([
      db.teamsGroup.findMany({ orderBy: BY_NAME, where: { id: { in: groupIds } } }),
      db.teamsPerson.findMany({ orderBy: BY_NAME, where: { id: { in: personIds } } }),
      db.teamsGroupPerson.findMany({ where: { groupId: { in: groupIds } } }),
      readToday(db, now),
    ]);

    const isHere = new Set(people.filter(({ leftOn }) => !leftOn).map(({ id }) => id));

    if (found.length !== groupIds.length || coming.some(({ personId }) => !isHere.has(personId))) {
      return notThere();
    }

    // Beside the door's own filter an empty `OR` is every row, so with nobody going nothing is asked.
    if (going.length > 0) {
      await db.teamsGroupPerson.deleteMany({ where: { OR: going } });
    }

    await db.teamsGroupPerson.createMany({
      data: coming.map((move) => ({ ...move, joinedOn: today })),
      skipDuplicates: true,
    });

    const led = groups.flatMap(({ groupId, leads }) => (leads ? [{ groupId, leads }] : []));

    if (led.length > 0) {
      await db.teamsGroupPerson.updateMany({
        data: { leads: false },
        where: { OR: led.map(({ groupId, leads }) => ({ groupId, personId: { notIn: leads } })) },
      });

      await db.teamsGroupPerson.updateMany({
        data: { leads: true },
        where: { OR: led.map(({ groupId, leads }) => ({ groupId, personId: { in: leads } })) },
      });
    }

    await giveAndTell(tx, { now, organizationId: actor.organizationId, personIds });

    const wasIn = (move: { groupId: string; personId: string }) =>
      held.some((own) => own.groupId === move.groupId && own.personId === move.personId);

    const came = coming.filter((move) => !wasIn(move));
    const went = going.filter((move) => wasIn(move));

    const toGroups = (moves: readonly { groupId: string }[]) =>
      namesOf(
        found,
        moves.map(({ groupId }) => groupId),
      );

    const toPeople = (moves: readonly { personId: string }[]) => {
      const ids = [...new Set(moves.map(({ personId }) => personId))];
      return { people: ids.length, who: ids.length > NAMED ? [] : namesOf(people, ids) };
    };

    const cameIds = new Set(came.map(({ personId }) => personId));
    const wentIds = new Set(went.map(({ personId }) => personId));

    return {
      aboutId: groupIds.length === 1 ? groupIds[0] : null,
      after: {
        ...toPeople(came),
        into: toGroups(came),
        /** Whoever came in somewhere is whoever left somewhere else, so it reads as one move. */
        isMove: cameIds.size > 0 && cameIds.symmetricDifference(wentIds).size === 0,
        ...(led.length > 0 && {
          leads: namesOf(
            people,
            led.flatMap(({ leads }) => leads),
          ),
        }),
      },
      before: { ...toPeople(went), outOf: toGroups(went) },
      output: { people: cameIds.union(wentIds).size },
    };
  },
  tool: false,
});
