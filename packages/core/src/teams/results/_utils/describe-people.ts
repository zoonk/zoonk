import { type TeamsWork, desc, tables } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { personLookSchema } from "../../people/person-look-contract";
import { type WorkState, workStateSchema } from "./work-state";

export const courseWorkSchema = z.object({
  doneOn: z.date().nullable(),
  dueOn: z.date().nullable(),
  id: uuidSchema(),
  look: personLookSchema,
  name: z.string(),
  state: workStateSchema,
});

type CourseWork = z.output<typeof courseWorkSchema>;

const STATE_ORDER = { done: 2, notYet: 1, started: 0 } as const satisfies Record<WorkState, number>;

/** Whoever has something left comes first, by its day. */
export function byStateThenDay(a: CourseWork, b: CourseWork): number {
  const toDay = ({ dueOn, state }: CourseWork) =>
    dueOn && state !== "done" ? dueOn.getTime() : Number.MAX_SAFE_INTEGER;

  return (
    STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
    toDay(a) - toDay(b) ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  );
}

type Rounds = readonly Pick<TeamsWork, "doneOn" | "dueOn">[];

/** The one that says where they are: what's open, or the last they finished. */
export function pickShown<Round extends Rounds[number]>(
  works: readonly Round[],
  { isDone }: { isDone: boolean },
): Round | undefined {
  return isDone
    ? works.find(({ doneOn }) => doneOn)
    : (works.find(({ doneOn }) => !doneOn) ?? works[0]);
}

/** The last day each has a record of it, wherever they took it. */
export async function readProvenOn(
  client: PeopleDb,
  { personIds, trainingId }: { personIds: readonly string[]; trainingId: string },
): Promise<ReadonlyMap<string | null, Date | null>> {
  const proofs = await client.$groups(
    tables.teamsProofs,
    { by: ["personId"], max: "doneOn" },
    matching.teamsProofs({ correctedBy: false, personId: { in: [...personIds] }, trainingId }),
  );

  return new Map(proofs.map(({ max, personId }) => [personId, max]));
}

/** Each with the day it's for or the day they finished, whoever has something left first. */
export async function describePeople(
  client: PeopleDb,
  { stateOf, trainingId }: { stateOf: ReadonlyMap<string, WorkState>; trainingId: string },
): Promise<CourseWork[]> {
  const personIds = [...stateOf.keys()];

  const [people, provenOn, lookOf] = await Promise.all([
    client.query.teamsPeople.findMany({
      columns: { id: true, name: true },
      where: { id: { in: personIds } },
      with: {
        works: {
          columns: { doneOn: true, dueOn: true },
          orderBy: (row) => [desc(row.round), desc(row.createdAt)],
          where: { kind: "training", trainingId },
        },
      },
    }),
    readProvenOn(client, { personIds, trainingId }),
    client.findLooks(personIds),
  ]);

  return people
    .map(({ id, name, works }) => {
      const state = stateOf.get(id) ?? "notYet";
      const shown = pickShown(works, { isDone: state === "done" });

      return {
        doneOn: shown?.doneOn ?? (state === "done" ? (provenOn.get(id) ?? null) : null),
        dueOn: shown?.dueOn ?? null,
        id,
        look: lookOf(id),
        name,
        state,
      };
    })
    .toSorted(byStateThenDay);
}
