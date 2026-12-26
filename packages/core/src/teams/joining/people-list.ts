import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import {
  droppedListInput,
  getUndoEnd,
  listRecent,
  startList,
  startedListOutput,
} from "./_utils/dropped-list";
import { readListToAdd } from "./_utils/known-people";
import { agreedSchema, madeSchema, planSchema } from "./_utils/list-contract";
import { matchColumns } from "./list/match-columns";
import { normalizeName } from "./list/person-name";
import { type ListPlan, firstRowOf, planList } from "./list/plan-list";
import { readPeople } from "./list/read-people";

export const startPeopleList = defineTeamsChange({
  input: droppedListInput,
  name: "startPeopleList",
  needs: "runs",
  output: startedListOutput,
  reach: "people",
  run: async ({ db }, { fileName, rows }) => {
    const [{ country }, teams] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { country: true } }).then(foundRow),
      db.query.teamsGroups.findMany({ columns: { name: true } }),
    ]);

    const matched = matchColumns(rows, { teams: teams.map(({ name }) => name) });

    const listed = matched ? readPeople(matched, { country }) : [];

    if (listed.length === 0) {
      return refuse("nobodyFound");
    }

    return startList(db, { fileName, kind: "people", lines: listed.length, rows: listed });
  },
  tool: false,
});

/** Somebody already there with the very name, and no two emails to tell them apart. */
function isOneName({ first, knownId, second }: ListPlan["doubts"][number]): boolean {
  return (
    knownId !== null &&
    normalizeName(first.name) === normalizeName(second.name) &&
    (!first.email || !second.email)
  );
}

export const readPeopleList = defineTeamsRead({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "readPeopleList",
  needs: "runs",
  output: planSchema,
  reach: "people",
  run: async ({ actor, db }, { listId }) => {
    const { list, listed, there } = await readListToAdd(db, { actor, listId });

    const { added, changed, doubts, ...plan } = planList({
      ...there,
      isFile: list.fileName !== null,
      listed,
    });

    return {
      ...plan,
      added: added.map(({ email, name, rows, teams: [team = null] }) => ({
        email,
        name,
        row: firstRowOf({ rows }),
        team,
      })),
      changed: changed.map(({ after, id, name, teams: [team = null] }) => ({
        email: after.email ?? null,
        id,
        name,
        number: after.number ?? null,
        place: after.place ?? null,
        team,
      })),
      doubts: doubts.map((doubt) => ({ ...doubt, isExact: isOneName(doubt) })),
      fileName: list.fileName,
      id: listId,
    };
  },
  tool: false,
});

export const listPeopleLists = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPeopleLists",
  needs: "runs",
  output: z.array(
    z.object({
      added: z.int().nonnegative(),
      appliedAt: z.date(),
      done: z.int().nonnegative(),
      fileName: z.string().nullable(),
      id: uuidSchema(),
      state: z.enum(["adding", "added", "undoing"]),
      total: z.int().nonnegative(),
      undoUntil: z.date(),
    }),
  ),
  reach: "people",
  run: async ({ db, now }) => {
    const lists = await listRecent(db, { kind: "people", now });

    return lists.flatMap(({ appliedAt, fileName, id, made: saved, rows }) => {
      const made = madeSchema.safeParse(saved).data;
      const agreed = agreedSchema.safeParse(rows).data;

      if (!appliedAt || !made || !agreed || made.state === "undone") {
        return [];
      }

      const { add, change, leave } = agreed;

      return [
        {
          added: made.added.length,
          appliedAt,
          done: made.added.length + made.changedCount + made.leftCount,
          fileName,
          id,
          state: made.state,
          total: add.length + change.length + leave.length,
          undoUntil: getUndoEnd(appliedAt),
        },
      ];
    });
  },
  tool: false,
});
