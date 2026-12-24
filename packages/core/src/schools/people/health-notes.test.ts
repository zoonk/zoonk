import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { defineSchoolList } from "../access/define-school-capability";
import { inSchools } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./health-notes";

const WORDS = "Peanuts. The pen is in the office";

/** A list whose writer took every note it was given. */
const listNotes = defineSchoolList({
  area: "notes",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: z.string() }),
  name: "listNotes",
  output: z.array(z.object({ kind: z.string() })),
  run: ({ reach }) => reach.personNote.findMany(),
});

describe("what everyone with a child must know", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
    const { personId, schoolId } = world.home;
    const happenedOn = new Date("2026-09-01");

    await workInSchool(schoolId, ({ db }) =>
      db.personNote.createMany({
        data: [
          { area: "health", happenedOn, kind: "medicine", personId },
          { area: "notes", happenedOn, kind: "kind-to-others", personId },
        ],
      }),
    );

    const sessionId = await world.signIn("office");
    await recordSecondStep({ sessionId, userId: world.accounts.office.id });

    await changeSchool(saveHealthNote, { isAlert: true, kind: "allergy", personId, words: WORDS });
  });

  async function readAlerts(persona: Persona, personId?: string) {
    await world.signIn(persona);
    return askSchool(listAlerts, { personId, schoolId: world.home.schoolId });
  }

  it.each<Persona>(["homeroom", "mathTeacher", "mother", "substitute"])(
    "is there for the %s with no second step, and nothing else of the child's health is",
    async (persona) => {
      await expect(readAlerts(persona)).resolves.toMatchObject({
        data: [{ kind: "allergy", personId: world.home.personId, words: WORDS }],
        status: "ready",
      });
    },
  );

  it("never reaches a parent who may not see the child, or someone with no child here", async () => {
    await expect(readAlerts("father")).resolves.toStrictEqual({ status: "notFound" });
    await expect(readAlerts("finance")).resolves.toStrictEqual({ status: "notFound" });
  });

  it("is sealed where it's kept and in the history", async () => {
    const [notes, history] = await inSchools({ read: [world.home.schoolId] }, async (db) => [
      await db.personNote.findMany({ where: { isAlert: true } }),
      await db.schoolHistory.findMany({ where: { capability: "saveHealthNote" } }),
    ]);

    expect(history).toMatchObject([{ after: { isAlert: true }, before: null }]);
    expect(JSON.stringify([notes, history])).not.toContain("Peanuts");
  });

  it("shows a list of ordinary notes no health note", async () => {
    await world.signIn("homeroom");

    await expect(askSchool(listNotes, { schoolId: world.home.schoolId })).resolves.toStrictEqual({
      data: [{ kind: "kind-to-others" }],
      status: "ready",
    });
  });

  it("is corrected by the family through the office", async () => {
    const { personId } = world.home;
    await world.signIn("mother");

    await expect(
      changeSchool(askToCorrectAlert, { personId, words: "It's sesame" }),
    ).resolves.toStrictEqual({ data: {}, status: "ready" });

    await expect(readAlerts("mother")).resolves.toMatchObject({ data: [{ words: WORDS }] });

    // Another child's isn't hers to talk about.
    const { personId: otherId, schoolId } = world.homeElsewhere;
    const data = { area: "health" as const, happenedOn: new Date(), kind: "allergy" };

    const other = await workInSchool(schoolId, ({ db }) =>
      db.personNote.create({ data: { ...data, isAlert: true, personId: otherId } }),
    );

    await expect(
      changeSchool(askToCorrectAlert, { noteId: other?.id, personId, words: "It's sesame" }),
    ).resolves.toStrictEqual({ reason: "notFound", status: "refused" });
  });

  it("takes two of one parent's changes at the same moment, from two devices", async () => {
    const { personId } = world.home;

    const answers = await Promise.all(
      (["mother", "motherByPhone", "mother", "motherByPhone"] as const).map((persona, index) =>
        world.as(persona, () =>
          changeSchool(askToCorrectAlert, { personId, words: `Sesame ${index}` }),
        ),
      ),
    );

    expect(answers.map(({ status }) => status)).toStrictEqual(["ready", "ready", "ready", "ready"]);
  });
});
