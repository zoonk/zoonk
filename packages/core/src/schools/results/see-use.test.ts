import { randomUUID } from "node:crypto";
import { tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { withinSchool } from "../_test-utils/within-school";
import { askSchool } from "../access/run-school-capability";
import { writeSchool } from "../seed/write-school";
import { seeTownUse, seeTownUseSquare, seeUse } from "./see-use";

const NOW = new Date("2026-10-14T15:00:00Z");
const MATH = { gradeKey: "6", subjectKey: "math" };

/** Only a school with classes is in a year. */
const CLASSES = [
  { grade: "6", name: "6A", students: [["Ana", "Cole"]], subjects: ["math"] },
] as const;

const shared = { confirmed: true, place: "US-TX", timeZone: "America/Chicago", year: 2026 };

/** By month: how many did something, of how many, and how many pieces in all. */
const writeUse = (
  schoolId: string,
  rows: readonly { done: number; enrolled: number; month: string; students: number }[],
) =>
  withinSchool(schoolId, async (client) => {
    await client
      .insert(tables.resultTallies)
      .values(
        rows.map(({ month, ...row }) => ({
          ...MATH,
          about: "use" as const,
          month: new Date(month),
          ...row,
        })),
      );
  });

describe("how much students do, in Results", () => {
  const key = randomUUID();
  let townId: string;
  let ids: string[];
  let office: Awaited<ReturnType<typeof userFixture>>;
  let principal: Awaited<ReturnType<typeof userFixture>>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    office = await userFixture({ name: "Tess Moreau" });
    principal = await userFixture({ name: "Paula Nadar" });
    const own = `${key}-${randomUUID()}`;

    townId = await writeSchool({
      ...shared,
      classes: [],
      key: own,
      kind: "network",
      name: "Alder County",
      staff: [
        {
          email: office.email,
          name: ["Tess", "Moreau"],
          place: { network: true },
          role: "townOffice",
        },
      ],
    });

    ids = await Promise.all(
      ["Aspen", "Birch", "Cedar"].map((name, index) =>
        writeSchool({
          ...shared,
          classes: CLASSES,
          key: `${own}-${name}`,
          name,
          parentKey: own,
          staff:
            index === 2
              ? [{ email: principal.email, name: ["Paula", "Nadar"], role: "principal" }]
              : [],
        }),
      ),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens on the last month with any work, and counts a school that did none of it", async () => {
    const [aspen = "", birch = "", cedar = ""] = ids;

    await writeUse(aspen, [
      { done: 90, enrolled: 30, month: "2026-09-01", students: 30 },
      { done: 0, enrolled: 30, month: "2026-10-01", students: 0 },
    ]);

    await writeUse(birch, [{ done: 0, enrolled: 20, month: "2026-09-01", students: 0 }]);
    await writeUse(cedar, [{ done: 10, enrolled: 50, month: "2026-09-01", students: 10 }]);

    await signInToSchool(office);

    await expect(
      ready(askSchool(seeTownUse, { month: null, schoolId: townId })),
    ).resolves.toMatchObject({
      cells: [{ ...MATH, each: 1, share: 0.4 }],
      month: "2026-09-01",
      months: ["2026-09-01"],
    });

    await signInToSchool(principal);

    await expect(ready(askSchool(seeUse, { month: null, schoolId: cedar }))).resolves.toMatchObject(
      { cells: [{ ...MATH, each: 0.2, share: 0.2 }] },
    );
  });

  it("never shows a handful of students, nor a school whose number would give them away", async () => {
    const [aspen = "", birch = "", cedar = ""] = ids;
    const month = "2026-10-01";
    await writeUse(aspen, [{ done: 2, enrolled: 3, month, students: 1 }]);
    await writeUse(birch, [{ done: 9, enrolled: 9, month, students: 9 }]);
    await writeUse(cedar, [{ done: 20, enrolled: 20, month, students: 10 }]);

    await signInToSchool(office);

    await expect(
      ready(askSchool(seeTownUseSquare, { ...MATH, month, schoolId: townId })),
    ).resolves.toMatchObject({
      parts: [
        { each: null, name: "Aspen", share: null },
        { each: null, name: "Birch", share: null },
        { each: 1, name: "Cedar", share: 0.5 },
      ],
      students: 32,
    });
  });
});
