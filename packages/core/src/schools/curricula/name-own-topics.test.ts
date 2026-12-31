import { nameTopics } from "@zoonk/ai/tasks/schools/name-topics";
import { db } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { changeSchool } from "../access/run-school-capability";
import { bringCurriculum } from "../settings/curricula";
import { nameOwnTopics, takeTopicsToName } from "./name-own-topics";

vi.mock("@zoonk/ai/tasks/schools/name-topics", { spy: true });

const TIDES = "Students read a tide table and say when a boat can leave the harbor safely";

const NAMES = [
  { name: "Tide tables", picture: "sailing ship" },
  { name: "Knots", picture: null },
];

/** A school that just brought two topics of its own, under one heading. */
async function bringTwo() {
  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students: [], subjects: ["math"] }],
  });

  const brought = await changeSchool(bringCurriculum, {
    name: "Our coast",
    sheet: {
      columns: { grade: 1, parent: 2, text: 0 },
      rows: [
        [TIDES, "6", "The sea"],
        ["Ties three knots", "6", "The sea"],
      ],
      subject: "math",
    },
    yearId: school.yearId,
  });

  expect(brought).toMatchObject({ data: { items: 2 }, status: "ready" });

  const take = async () => {
    // Other tests' schools may owe theirs too.
    const batches = await takeTopicsToName(new Date());
    return batches.filter(({ schoolId }) => schoolId === school.schoolId);
  };

  const readItems = () =>
    school.within((client) =>
      client.query.curriculumItems.findMany({
        columns: { picture: true, shortTitle: true },
        orderBy: { position: "asc" },
        where: { isTeachable: true, schoolId: school.schoolId },
      }),
    );

  const countOwed = () =>
    db.query.schoolDues
      .findMany({ where: { kind: "nameTopics", schoolId: school.schoolId } })
      .then(({ length }) => length);

  return { countOwed, readItems, take };
}

describe("naming the topics a school brought", () => {
  afterEach(() => {
    vi.mocked(nameTopics).mockReset();
  });

  it("gives each its name and picture in one call, and is never asked again", async () => {
    vi.mocked(nameTopics).mockResolvedValue(taskResult(NAMES) as never);
    const { countOwed, readItems, take } = await bringTwo();
    const batches = await take();

    expect(batches).toHaveLength(1);
    await Promise.all(batches.map((batch) => nameOwnTopics(batch)));
    // A step that runs again finds nothing left to pay for.
    await Promise.all(batches.map((batch) => nameOwnTopics(batch)));

    expect(vi.mocked(nameTopics).mock.calls).toHaveLength(1);

    expect(vi.mocked(nameTopics).mock.calls[0]?.[0].topics).toStrictEqual([
      { grades: "6", heading: "The sea", subject: "math", text: TIDES },
      { grades: "6", heading: "The sea", subject: "math", text: "Ties three knots" },
    ]);

    await expect(readItems()).resolves.toStrictEqual([
      { picture: "sailing ship", shortTitle: "Tide tables" },
      { picture: null, shortTitle: "Knots" },
    ]);

    await expect(countOwed()).resolves.toBe(0);
  });

  it("keeps the school's own words when the model fails, and owes the names still", async () => {
    vi.mocked(nameTopics).mockRejectedValue(new Error("No answer"));
    const { countOwed, readItems, take } = await bringTwo();
    const [batch] = await take();

    await expect(batch && nameOwnTopics(batch)).rejects.toThrow("No answer");

    await expect(readItems()).resolves.toStrictEqual([
      { picture: null, shortTitle: null },
      { picture: null, shortTitle: null },
    ]);

    await expect(countOwed()).resolves.toBe(1);
  });
});
