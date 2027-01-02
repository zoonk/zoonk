import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { beforeEach, describe, expect, it } from "vitest";
import { signInToSchool } from "../_test-utils/sign-in";
import { followRoll } from "../absences/follow-roll";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import { makeClass } from "../classes/make-class";
import { addNamedSubject } from "../classes/own-subjects";
import { seeClassSetup } from "../classes/see-class-setup";
import { bring } from "../imports/_test-utils/bring";
import { answerImport, saveImport } from "../imports/import-capabilities";
import { seeImport } from "../imports/see-import";
import { addGuardian } from "../people/custody";
import { getMyAreas } from "./my-schools";
import { openSchool } from "./open-school";

const seeSubjects = async (classId: string) => {
  const seen = await askSchool(seeClassSetup, { classId });
  return seen.status === "ready" ? seen.data.subjects.map(({ key }) => key) : [];
};

describe("a university", { timeout: 60_000 }, () => {
  let schoolId: string;
  let principalId: string;

  const make = async (name: string) => {
    const made = await changeSchool(makeClass, { gradeKeys: ["university"], name, schoolId });
    return made.status === "ready" ? made.data.classId : "";
  };

  beforeEach(async () => {
    const principal = await userFixture({ name: "Maud Ellery" });
    const sessionId = await signInToSchool(principal);
    await recordSecondStep({ sessionId, userId: principal.id });

    const opened = await openSchool({
      from: "typed",
      isUniversity: true,
      key: randomUUID(),
      name: "Larkfield College",
      place: "BR",
      timeZone: "UTC",
      town: "Alder",
    });

    schoolId = opened.status === "opened" ? opened.schoolId : "";

    await db
      .update(tables.schools)
      .set({ confirmedAt: new Date() })
      .where(eq(tables.schools.id, schoolId));

    const login = await db.query.schoolLogins.findFirst({ where: { schoolId } });
    principalId = login?.personId ?? "";
  });

  it("has nobody's family to write to or to answer for", async () => {
    const areas = await getMyAreas({ schoolId });

    expect(areas).toMatchObject({ classes: "change", contacts: "change", people: "change" });
    expect(areas).not.toHaveProperty("custody");
    expect(areas).not.toHaveProperty("messages");

    await expect(
      changeSchool(addGuardian, {
        adult: { givenName: "Rosa" },
        getsMessages: true,
        mayPickUp: false,
        maySee: true,
        personId: principalId,
        relation: "mother",
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("names its own subjects, and one name is one subject in every class", async () => {
    const [first, second] = [await make("Calculus 1, A"), await make("Calculus 1, B")];

    await expect(seeSubjects(first)).resolves.toStrictEqual([]);

    await Promise.all([
      changeSchool(addNamedSubject, { classId: first, name: "Cálculo 1" }),
      changeSchool(addNamedSubject, { classId: second, name: " cálculo  1 " }),
    ]);

    const [own] = await seeSubjects(first);

    expect(own).toMatch(/^own-/u);
    await expect(seeSubjects(second)).resolves.toStrictEqual([own]);

    // A new class doesn't start with what the others study.
    await expect(seeSubjects(await make("Civil Law"))).resolves.toStrictEqual([]);
  });

  it("brings a list with no question about grades or whose the emails are", async () => {
    const importId = await bring(
      schoolId,
      "Nome\tTurma\tE-mail\nBeatriz Lacerda\tCálculo 1 - A\tbeatriz@uni.example\nDalva Moura\tDireito Civil 2\tdalva@uni.example",
    );

    await expect(askSchool(seeImport, { importId, schoolId })).resolves.toMatchObject({
      data: { doubts: { classes: [], emails: null, grades: [], pair: null, sharedName: null } },
    });

    await changeSchool(answerImport, { answers: {}, importId, schoolId });

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toMatchObject({
      data: { classes: 2, people: 2 },
      status: "ready",
    });

    const saved = await workInSchool(schoolId, ({ db: client }) =>
      client.query.studentEmails.findMany({ orderBy: { address: "asc" } }),
    );

    expect(saved?.map(({ address }) => address)).toStrictEqual([
      "beatriz@uni.example",
      "dalva@uni.example",
    ]);
  });

  it("looks for nobody who didn't come to class", async () => {
    const day = new Date(getIsoDay({ now: new Date(), timeZone: "UTC" }));

    const followed = await workInSchool(schoolId, async ({ db: client, school }) => ({
      ...(await followRoll({
        by: principalId,
        day,
        db: client,
        enrollmentIds: [randomUUID()],
        now: new Date(),
        school,
      })),
      cases: await client.$count(tables.absences),
    }));

    expect(followed).toStrictEqual({ cases: 0, isRinging: false });
  });
});
