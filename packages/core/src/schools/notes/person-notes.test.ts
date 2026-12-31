import { beforeAll, describe, expect, it } from "vitest";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { seeAsks } from "../safety/see-asks";
import { planHelpersToTell } from "../safety/tell-helpers";
import { removeNote, saveNote, seeNotes } from "./person-notes";

describe("a note about a student", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  const write = (given: { familySees?: boolean; kind: string; words: string }) =>
    world.as("homeroom", async () => {
      const answer = await changeSchool(saveNote, {
        familySees: false,
        personId: world.home.personId,
        ...given,
      });

      return answer.status === "ready" ? answer.data.id : "";
    });

  const wordsFor = (persona: Persona) =>
    world.as(persona, async () => {
      const answer = await askSchool(seeNotes, { personId: world.home.personId });
      return answer.status === "ready" ? answer.data.notes.map(({ words }) => words) : [];
    });

  const listConcerns = () =>
    workInSchool(world.home.schoolId, ({ db }) => db.query.concerns.findMany());

  it("shows a family only what was written for it", async () => {
    await write({ familySees: true, kind: "helped", words: "Explained ratios to Omar" });
    await write({ kind: "onThePhone", words: "Third time this week" });

    await expect(wordsFor("mother")).resolves.toStrictEqual(["Explained ratios to Omar"]);
    await expect(wordsFor("homeroom")).resolves.toHaveLength(2);
  });

  // Named by mistake, an adult the school keeps from the child would be thought to have read about them.
  it("names who in the family would read one, and never whoever may not see the child", async () => {
    const readersFor = (persona: Persona) =>
      world.as(persona, async () => {
        const answer = await askSchool(seeNotes, { personId: world.home.personId });
        return answer.status === "ready" ? answer.data.readers : null;
      });

    await expect(readersFor("homeroom")).resolves.toStrictEqual(["Maya Moss"]);
    await expect(readersFor("mother")).resolves.toStrictEqual([]);
  });

  it("reaches the person the school named when someone was hurt, until it's taken back", async () => {
    const [first, second] = [
      await write({ kind: "hurtSomeone", words: "Pushed Ben on the stairs" }),
      await write({ kind: "hurtSomeone", words: "" }),
    ];

    const [concern] = (await listConcerns()) ?? [];

    expect(concern).toMatchObject({ seen: [{ noteId: first }, { noteId: second }] });

    // The first the school named hears first, as when a student asks.
    const told = await planHelpersToTell({
      now: new Date(),
      work: { rowId: concern?.id ?? "", schoolId: world.home.schoolId },
    });

    expect(told.map(({ personId }) => personId)).toStrictEqual([world.staffId("counselor")]);

    await expect(
      world.as("counselor", () => openSchoolRecord(seeAsks, { schoolId: world.home.schoolId })),
    ).resolves.toMatchObject({
      data: {
        asks: [
          { notes: [{ words: "Pushed Ben on the stairs" }, { words: null }], why: "hurtSomeone" },
        ],
      },
    });

    await world.as("homeroom", () =>
      Promise.all(
        [first, second].map((noteId) =>
          changeSchool(removeNote, { noteId, personId: world.home.personId }),
        ),
      ),
    );

    await expect(listConcerns()).resolves.toStrictEqual([]);
  });
});
