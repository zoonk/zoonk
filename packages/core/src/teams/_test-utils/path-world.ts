import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";
import { type Persona } from "./teams-world";

const FAR_OFF = new Date("2099-01-08");

type People = Record<Persona, { id: string }>;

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

  const { id: pathId } = foundRow(
    await db
      .insert(tables.teamsPaths)
      .values({ rows: [], title: "First month in Support" })
      .returning(),
  );

  // Every row of a month is given at one instant, which is what tells one giving from another.
  const createdAt = new Date();

  const made = await Promise.all(
    Object.entries(CHECKS).map(async ([checker, about]) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of `CHECKS`.
      const checkerId = people[checker as Checker].id;
      const personId = people[about].id;
      const words = "Listen to three calls";

      const { id: assignmentId } = foundRow(
        await db
          .insert(tables.teamsAssignments)
          .values({ checkerId, createdAt, kind: "task", pathId, whoeverJoins: false, words })
          .returning(),
      );

      await db.insert(tables.teamsAssignmentTargets).values({ assignmentId, personId });

      const { id: workId } = foundRow(
        await db
          .insert(tables.teamsWorks)
          .values({ assignmentId, dueOn: FAR_OFF, kind: "task", personId })
          .returning(),
      );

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
  await db.update(tables.teamsPaths).set({ rows }).where(eq(tables.teamsPaths.id, pathId));

  return {
    checkOf: (persona: Persona) => made.find(({ checker }) => checker === persona)?.workId ?? "",
    pathId,
  };
}
