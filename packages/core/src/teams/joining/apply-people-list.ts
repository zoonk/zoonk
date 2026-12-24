import { toUTCMidnight } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { endStays } from "../people/stays";
import { findOpenList, readKnown, toDay } from "./_utils/known-people";
import { MAX_ROWS, type Made, personFieldsSchema } from "./_utils/list-contract";
import { addToTeams, moveTo } from "./_utils/list-teams";
import { type ListPlan, planList } from "./list/plan-list";
import { NO_INVITATION } from "./tokens";

type Added = { id: string; person: ListPlan["added"][number] };

async function addEverybody(
  db: PeopleDb,
  { added, listId, now }: { added: ListPlan["added"]; listId: string; now: Date },
): Promise<Added[]> {
  const rows = await db.teamsPerson.createManyAndReturn({
    data: added.map(({ email, firstDay, language, name, number, place }) => ({
      approvedAt: now,
      email,
      firstDay: firstDay ? new Date(firstDay) : null,
      importId: listId,
      language,
      name,
      number,
      place,
    })),
  });

  return rows.flatMap(({ id }, index) => {
    const person = added[index];
    return person ? [{ id, person }] : [];
  });
}

async function changePeople(db: PeopleDb, changed: ListPlan["changed"]): Promise<Made["changed"]> {
  const before = await db.teamsPerson.findMany({
    where: { id: { in: changed.map(({ id }) => id) } },
  });

  const byId = new Map(before.map((person) => [person.id, person]));

  await Promise.all(
    changed.map(({ after: { firstDay, ...after }, id }) =>
      db.teamsPerson.updateMany({
        data: {
          ...after,
          ...("email" in after && NO_INVITATION),
          ...(firstDay && { firstDay: new Date(firstDay) }),
        },
        where: { id },
      }),
    ),
  );

  return changed.flatMap(({ after, id }) => {
    const person = byId.get(id);

    if (!person || Object.keys(after).length === 0) {
      return [];
    }

    const had = { ...person, firstDay: toDay(person.firstDay) };

    return [
      {
        before: personFieldsSchema.parse(pickKeys(had, Object.keys(after))),
        hadCome: person.userId !== null,
        id,
      },
    ];
  });
}

function pickKeys(from: object, keys: readonly string[]) {
  return Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key)));
}

/**
 * Adds everybody new, moves who moved and takes out only who somebody said. It works the plan out again under the
 * company's lock, so a list applied twice adds nobody twice. Whoever comes in waits for `letListIn`.
 */
export const applyPeopleList = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    /** The answer to each doubt: whether it's the same person. One left out is two people. */
    answers: z.record(z.string(), z.boolean()).default({}),
    /** Who, of the ones missing on this list, left. */
    left: z.array(uuidSchema()).max(MAX_ROWS).default([]),
    listId: uuidSchema(),
  }),
  name: "applyPeopleList",
  needs: "runs",
  output: z.object({
    added: z.int().nonnegative(),
    changed: z.int().nonnegative(),
    left: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { answers, left, listId }) => {
    const [open, known] = await Promise.all([findOpenList(db, listId), readKnown(db, actor)]);

    if (!open) {
      return notThere();
    }

    if (open.list.appliedAt) {
      return refuse("alreadyAdded");
    }

    const plan = planList({ answers, known, listed: open.listed });
    const added = await addEverybody(db, { added: plan.added, listId, now });
    const changed = await changePeople(db, plan.changed);
    const today = toUTCMidnight(now);

    const teams = await addToTeams(db, {
      people: [
        ...added.map(({ id, person }) => ({ id, lead: person.lead, teams: person.teams })),
        ...plan.changed.map(({ id, teams: listed }) => ({ id, lead: null, teams: listed })),
      ],
      today,
    });

    const moved = await moveTo(db, {
      joined: teams.joined,
      people: plan.changed.filter(({ teams: listed }) => listed.length === 1).map(({ id }) => id),
    });

    const missing = new Set(plan.missing.map(({ id }) => id));

    const gone = await endStays(tx, {
      now,
      organizationId: actor.organizationId,
      personIds: left.filter((id) => missing.has(id)),
    });

    // Whoever runs or owns it is never among the missing, so an owner always stays.
    const ended = gone === "lastOwner" ? [] : gone;

    const made: Made = {
      added: added.map(({ id }) => id),
      changed,
      ended,
      groups: teams.groups,
      joined: teams.joined,
      left: moved,
    };

    await db.teamsImport.updateMany({ data: { appliedAt: now, made }, where: { id: listId } });

    const output = { added: added.length, changed: plan.changed.length, left: ended.length };

    return {
      aboutId: listId,
      after: { fileName: open.list.fileName, ...output },
      before: null,
      output,
    };
  },
  tool: false,
});
