import { randomUUID } from "node:crypto";
import { type SystemDb } from "../access/system-db";
import { type Persona } from "./teams-world";

const FAR_OFF = new Date("2099-01-08");

type People = Record<Persona, { id: string }>;

/** Each of these says when somebody new did something, and the last one is about the Warehouse. */
const CHECKS = {
  elena: "carla",
  leo: "noah",
  marcus: "noah",
  nina: "noah",
  noah: "nina",
  priya: "noah",
  writer: "noah",
} as const satisfies Partial<Record<Persona, Persona>>;

type Checker = keyof typeof CHECKS;

/** A first month under way in both teams, with something for each of Support to say of somebody new. */
export async function makeFirstMonth({
  db,
  isEmpty,
  people,
}: {
  db: SystemDb;
  isEmpty: boolean;
  people: People;
}) {
  if (isEmpty) {
    return { checkOf: () => "", pathId: "" };
  }

  const { id: pathId } = await db.teamsPath.create({
    data: { rows: [], title: "First month in Support" },
  });

  // Every row of a month is given at one instant, which is what tells one giving from another.
  const createdAt = new Date();

  const made = await Promise.all(
    Object.entries(CHECKS).map(async ([checker, about]) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of `CHECKS`.
      const checkerId = people[checker as Checker].id;
      const personId = people[about].id;
      const words = "Listen to three calls";

      const { id: assignmentId } = await db.teamsAssignment.create({
        data: { checkerId, createdAt, kind: "task", pathId, whoeverJoins: false, words },
      });

      await db.teamsAssignmentTarget.create({ data: { assignmentId, personId } });

      const { id: workId } = await db.teamsWork.create({
        data: { assignmentId, dueOn: FAR_OFF, kind: "task", personId },
      });

      const row = {
        given: [{ assignmentId, from: "2099-01-08" }],
        id: randomUUID(),
        thing: {
          at: null,
          day: 1,
          kind: "do",
          who: { kind: "person", personId: checkerId },
          words,
        },
      };

      return { checker, row, workId };
    }),
  );

  const rows = made.map(({ row }) => row);
  await db.teamsPath.updateMany({ data: { rows }, where: { id: pathId } });

  return {
    /** What waits for each one's word about somebody new. */
    checkOf: (persona: Persona) => made.find(({ checker }) => checker === persona)?.workId ?? "",
    pathId,
  };
}
