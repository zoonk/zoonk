import { eq, foundRow, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { inSchools } from "../access/in-schools";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import { seeFamily, seeFamilyRequests } from "../families/family-people";
import { askToCorrectAlert, saveHealthNote, seeHealth, settleAskedAlert } from "./health-notes";
import { seePerson } from "./see-person";

const ALLERGY = "Peanut allergy. Her EpiPen is in the office";
const PRIVATE = "Sees a doctor on Tuesdays";

describe("a child's health", () => {
  let world: SchoolWorld;

  async function signInOffice() {
    const sessionId = await world.signIn("office");
    await recordSecondStep({ sessionId, userId: world.accounts.office.id });
  }

  beforeAll(async () => {
    world = await makeSchoolWorld();
    const { personId } = world.home;
    await signInOffice();

    await changeSchool(saveHealthNote, {
      isAlert: true,
      kind: "allergy",
      personId,
      words: ALLERGY,
    });

    await changeSchool(saveHealthNote, {
      isAlert: false,
      kind: "condition",
      personId,
      words: PRIVATE,
    });
  });

  const seen = (persona: Persona) =>
    world.as(persona, () => askSchool(seePerson, { personId: world.home.personId }));

  it.each<Persona>(["homeroom", "mathTeacher", "substitute"])(
    "tells the %s what everyone must know, with no second step, and nothing else of it",
    async (persona) => {
      await expect(seen(persona)).resolves.toMatchObject({
        data: { student: { alerts: [ALLERGY] } },
        status: "ready",
      });
    },
  );

  it("is told to the family in the school's words, and never to a parent who may not see the child", async () => {
    const { personId } = world.home;
    const family = () => askSchool(seeFamily, { personId });

    await expect(world.as("mother", family)).resolves.toMatchObject({
      data: { alerts: [ALLERGY] },
    });

    await expect(world.as("father", family)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("opens whole only after the second step", async () => {
    const { personId } = world.home;
    await world.signIn("principal");

    await expect(openSchoolRecord(seeHealth, { personId })).resolves.toStrictEqual({
      status: "secondStepNeeded",
    });

    await world.signIn("homeroom");

    await expect(openSchoolRecord(seeHealth, { personId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("is sealed where it's kept and in the history", async () => {
    const [notes, history] = await inSchools({ read: [world.home.schoolId] }, async (db) => [
      await db.query.personNotes.findMany({ where: { area: "health" } }),
      await db.query.schoolHistories.findMany({ where: { capability: "saveHealthNote" } }),
    ]);

    expect(history).toHaveLength(2);
    expect(JSON.stringify([notes, history])).not.toMatch(/Peanut|doctor/u);
  });

  it("follows a child whose second record is joined to the first", async () => {
    const { schoolId } = world.home;

    const [kept, second] = await workInSchool(schoolId, async ({ db }) => {
      const make = () =>
        db
          .insert(tables.schoolPeople)
          .values({ givenName: "Ode", searchName: "ode" })
          .returning()
          .then(foundRow);

      return [await make(), await make()];
    }).then((made) => made ?? []);

    await signInOffice();

    await changeSchool(saveHealthNote, {
      isAlert: true,
      kind: "medicine",
      personId: second?.id ?? "",
      words: "Inhaler",
    });

    await workInSchool(schoolId, ({ db }) =>
      db
        .update(tables.schoolPeople)
        .set({ mergedIntoId: kept?.id })
        .where(eq(tables.schoolPeople.id, second?.id ?? ""))
        .returning()
        .then(foundRow),
    );

    await expect(askSchool(seePerson, { personId: kept?.id ?? "" })).resolves.toMatchObject({
      data: { student: { alerts: ["Inhaler"] } },
    });
  });

  it("waits for the office when the family says it's wrong, and changes nothing by itself", async () => {
    const { personId, schoolId } = world.home;
    const words = "It's sesame too";
    const asking = () => changeSchool(askToCorrectAlert, { personId, words });
    // Pressed on two devices at once.
    await Promise.all([world.as("mother", asking), world.as("motherByPhone", asking)]);

    const requests = await world.as("office", () => askSchool(seeFamilyRequests, { schoolId }));

    // The list says only who asked: the words are about health, so they open with the rest of it.
    expect(requests).toMatchObject({ data: [{ childId: personId, what: "alert" }] });
    expect(JSON.stringify(requests)).not.toContain("sesame");

    await expect(seen("homeroom")).resolves.toMatchObject({
      data: { student: { alerts: [ALLERGY] } },
    });

    const requestId = requests.status === "ready" ? (requests.data[0]?.id ?? "") : "";
    await signInOffice();

    await expect(openSchoolRecord(seeHealth, { personId })).resolves.toMatchObject({
      data: { asked: [{ id: requestId, words }] },
    });

    await changeSchool(settleAskedAlert, { personId, requestId });

    await expect(askSchool(seeFamilyRequests, { schoolId })).resolves.toMatchObject({ data: [] });
  });
});
