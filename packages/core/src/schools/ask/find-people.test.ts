import { foundRow, tables } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool } from "../_test-utils/term-marks";
import { askSchool } from "../access/run-school-capability";
import { findPeople } from "./find-people";

describe("finding somebody by what's typed", () => {
  let school: OneSchool;

  async function find(typed: string) {
    const answer = await askSchool(findPeople, { schoolId: school.schoolId, typed });

    if (answer.status !== "ready") {
      throw new Error(`Expected people, got ${answer.status}`);
    }

    return answer.data.people;
  }

  async function names(typed: string) {
    const people = await find(typed);
    return people.map(({ name }) => name);
  }

  beforeAll(async () => {
    school = await makeOneSchool({
      classes: [
        {
          grade: "6",
          name: "6A",
          students: [
            ["Ana", "Maria Prado"],
            ["Maria", "Silva"],
            ["Maria", "Costa"],
            ["Rosemarie", "Klein"],
            ["João", "Conceição"],
            ["Łucja", "O’Brien"],
          ],
          subjects: ["math"],
        },
      ],
    });

    await school.within(async (db) => {
      const adult = foundRow(
        await db
          .insert(tables.schoolPeople)
          .values({ familyName: "Brandt", givenName: "Inga", searchName: "inga brandt" })
          .returning(),
      );

      await db
        .insert(tables.guardians)
        .values({
          adultId: adult.id,
          childId: school.personId(["Rosemarie", "Klein"]),
          getsMessages: true,
          mayPickUp: true,
          maySee: true,
          relation: "mother",
        });
    });
  });

  beforeEach(() => school.signIn());

  it("puts who starts with it first, then any of their names, then anywhere in it", async () => {
    await expect(names("mar")).resolves.toStrictEqual([
      "Maria Costa",
      "Maria Silva",
      "Ana Maria Prado",
      "Rosemarie Klein",
    ]);
  });

  it("doesn't mind accents, case or half a last name", async () => {
    await expect(names("JOAO conc")).resolves.toStrictEqual(["João Conceição"]);
    await expect(names("lucja o'brien")).resolves.toStrictEqual(["Łucja O’Brien"]);
  });

  it("finds a student by an adult's name, and says whose", async () => {
    const found = await find("inga brandt");

    expect(found.map(({ children, family, name }) => ({ children, family, name }))).toStrictEqual([
      { children: ["Rosemarie Klein"], family: null, name: "Inga Brandt" },
      { children: [], family: "Inga Brandt", name: "Rosemarie Klein" },
    ]);
  });

  it("finds who a sentence names, by all it says of them", async () => {
    const found = await find("write to maria silva's family");

    expect(found.map(({ name, named }) => ({ name, named }))).toStrictEqual([
      { name: "Maria Silva", named: ["maria", "silva"] },
    ]);
  });

  it("finds nobody in a sentence that names nobody", async () => {
    await expect(names("how do I print report cards")).resolves.toStrictEqual([]);
  });
});
