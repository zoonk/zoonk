import { del, put } from "@vercel/blob";
import { eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { duringNextUpload, keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool, signInWithSchoolSession } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { holdRecords } from "../data/hold-records";
import { takeRecords } from "../data/take-records";
import { seeClass as openClass } from "../day/see-class";
import { listChildren } from "../families/list-children";
import { oweTallies } from "../results/owe-tallies";
import { seeResults } from "../results/see-results";
import { seeResultSkills } from "../results/see-skills";
import { tallyResults } from "../results/tally-results";
import { listMyWork } from "../student/list-my-work";
import { checkWork } from "../work/check-work";
import { handIn } from "../work/hand-in";
import { readWorkFile, storeStagePhoto } from "../work/store-work-file";
import { saveStage, setStagePhoto, showStages } from "./check-stage";
import { seeClassStages } from "./see-class-stages";
import { seeShownWriting, seeWritingRoad } from "./see-writing-road";

const DAY = 86_400_000;
const NOW = new Date("2026-08-12T13:00:00Z");
const ANITA = ["Anita", "Lobo"] as const;
const BRENO = ["Breno", "Dias"] as const;
/** In the same class, and too old for it. */
const CAIO = ["Caio", "Rosa"] as const;

type School = Awaited<ReturnType<typeof makeOneSchool>>;
type Name = readonly [string, string];

describe("how a child learns to write", () => {
  let school: School;
  let mathTeacher: Account;
  let mother: Account;
  let subjectId: string;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    [mathTeacher, mother] = await Promise.all([userFixture(), userFixture()]);

    school = await makeOneSchool({
      classes: [
        {
          grade: "1",
          name: "1º B",
          students: [ANITA, BRENO, CAIO],
          subjects: ["math", "portuguese"],
        },
      ],
      families: [
        {
          children: [{ maySee: true, name: ANITA }],
          email: mother.email,
          name: ["Rosa", "Lobo"],
          relation: "mother",
        },
      ],
      place: "BR",
      staff: [
        { name: ["Carl", "Yoon"], role: "counselor" },
        {
          email: mathTeacher.email,
          name: ["Marta", "Reis"],
          place: { inClass: "1º B", subject: "math" },
          role: "teacher",
        },
      ],
      timeZone: "America/Sao_Paulo",
    });

    subjectId = school.subjectId("1º B", "portuguese");
  });

  afterEach(() => vi.useRealTimers());

  const save = (name: Name, stageKey: string | null) =>
    ready(
      changeSchool(saveStage, {
        classSubjectId: subjectId,
        enrollmentId: school.enrollmentId(name),
        stageKey,
      }),
    );

  const seeClass = () => ready(askSchool(seeClassStages, { classId: school.classId("1º B") }));

  const show = (isShown: boolean, workIds: string[]) =>
    ready(changeSchool(showStages, { classSubjectId: subjectId, isShown, workIds }));

  async function seeAsMother(name: Name = ANITA) {
    await signInToSchool(mother);
    const seen = await askSchool(seeShownWriting, { personId: school.personId(name) });
    await school.signIn();
    return seen;
  }

  it("reaches a family only once it's shown, in plain words, and never another's", async () => {
    keepBlobStoreInMemory();

    const page = await sharp({ create: { background: "#fff", channels: 3, height: 40, width: 30 } })
      .png()
      .toBuffer();

    const takePhoto = () =>
      storeStagePhoto({
        classSubjectId: subjectId,
        enrollmentId: school.enrollmentId(ANITA),
        upload: { bytes: page, name: "page.png" },
      });

    const stored = await takePhoto();

    const { workId } = await save(ANITA, "syllabic");
    const { workId: other } = await save(BRENO, "alphabetic");
    const name = "data" in stored ? (stored.data.files[0]?.name ?? "") : "";

    const openAsMother = async (id: string) => {
      await signInToSchool(mother);
      const { status } = await readWorkFile({ ifNoneMatch: null, name, workId: id });
      await school.signIn();
      return status;
    };

    // What the office downloads when her family asks for it.
    const listCopiedWork = async () => {
      await school.signInAgain();

      const { students } = await ready(
        takeRecords({ language: "pt", whose: { personId: school.personId(ANITA) } }),
      );

      const copies = await Array.fromAsync(students);
      return copies.flatMap(({ years }) => years.flatMap(({ work }) => work));
    };

    await expect(seeAsMother()).resolves.toMatchObject({ data: null, status: "ready" });
    await expect(openAsMother(workId)).resolves.toBe("notFound");
    await expect(listCopiedWork()).resolves.toStrictEqual([]);

    await show(true, [workId, other]);

    const shown = await seeAsMother();

    expect(shown).toMatchObject({
      data: {
        about: { pt: "Escreve uma letra para cada parte da palavra." },
        day: "2026-08-12",
        photo: { name, workId },
      },
    });

    expect(JSON.stringify(shown)).not.toMatch(/syllabic|silábica/iu);
    await expect(openAsMother(workId)).resolves.toBe("ready");
    await expect(listCopiedWork()).resolves.toMatchObject([{ files: [expect.any(String)] }]);
    await expect(seeAsMother(BRENO)).resolves.toMatchObject({ status: "notFound" });
    await expect(openAsMother(other)).resolves.toBe("notFound");

    // Another page, or a stage put right, is something nobody showed them.
    await takePhoto();

    await expect(seeAsMother()).resolves.toMatchObject({ data: null });

    await show(true, [workId]);
    await save(ANITA, "syllabic-alphabetic");

    await expect(seeAsMother()).resolves.toMatchObject({ data: null });
  });

  it("keeps the photo that was there, and who sees it, until another is stored", async () => {
    const blobs = keepBlobStoreInMemory();

    const bytes = await sharp({
      create: { background: "#fff", channels: 3, height: 40, width: 30 },
    })
      .png()
      .toBuffer();

    const takePhoto = () =>
      storeStagePhoto({
        classSubjectId: subjectId,
        enrollmentId: school.enrollmentId(ANITA),
        upload: { bytes, name: "page.png" },
      });

    // The first of two taken in a row arrives last, and is nobody's by then.
    duringNextUpload(takePhoto);
    await takePhoto();
    const [first = "", ...left] = blobs.keys();

    expect(left).toStrictEqual([]);

    const { workId } = await save(ANITA, "syllabic");
    await show(true, [workId]);
    vi.mocked(put).mockRejectedValueOnce(new Error("The line dropped"));

    await expect(takePhoto()).rejects.toThrow("The line dropped");
    await expect(seeAsMother()).resolves.toMatchObject({ data: { photo: { workId } } });

    expect([...blobs.keys()]).toStrictEqual([first]);

    await takePhoto();
    const [second, ...others] = blobs.keys();

    await expect(seeAsMother()).resolves.toMatchObject({ data: null });

    expect(others).toStrictEqual([]);
    expect(second).not.toBe(first);

    // One the store couldn't delete keeps its name, so the next photo finds it.
    vi.mocked(del).mockRejectedValueOnce(new Error("The store is away"));

    await expect(takePhoto()).rejects.toThrow("The store is away");

    await takePhoto();

    expect(blobs.size).toBe(1);
  });

  it("keeps a photo while the records are held, and still takes a first one", async () => {
    const blobs = keepBlobStoreInMemory();

    const bytes = await sharp({
      create: { background: "#fff", channels: 3, height: 40, width: 30 },
    })
      .png()
      .toBuffer();

    const takePhoto = (name: Name) =>
      storeStagePhoto({
        classSubjectId: subjectId,
        enrollmentId: school.enrollmentId(name),
        upload: { bytes, name: "page.png" },
      });

    const takeOut = (name: Name) =>
      changeSchool(setStagePhoto, {
        classSubjectId: subjectId,
        ending: null,
        enrollmentId: school.enrollmentId(name),
      });

    await takePhoto(ANITA);
    const before = [...blobs.keys()];
    await school.signInAgain();

    await ready(
      changeSchool(holdRecords, {
        askedBy: "A court",
        personId: null,
        schoolId: school.schoolId,
        until: "2026-12-01",
        why: "A case",
      }),
    );

    await expect(takePhoto(ANITA)).resolves.toMatchObject({ reason: "held" });
    await expect(takeOut(ANITA)).resolves.toMatchObject({ reason: "held" });
    expect([...blobs.keys()]).toStrictEqual(before);

    // Nothing of Breno's is lost by a first one.
    await expect(takePhoto(BRENO)).resolves.toMatchObject({ status: "ready" });
  });

  it("is nothing a child was given, hands in or is told", async () => {
    const { workId } = await save(ANITA, "pre-syllabic");
    await show(true, [workId]);

    const { assignmentId } = await school.within(async (db) => {
      const [work] = await db.query.works.findMany({ where: { id: workId } });
      return { assignmentId: work?.assignmentId ?? "" };
    });

    // The words for a text never write over it.
    await expect(
      changeSchool(checkWork, { result: "again", words: "", workId }),
    ).resolves.toMatchObject({ reason: "notHandedIn" });

    await signInWithSchoolSession({ personId: school.personId(ANITA), schoolId: school.schoolId });

    const { work } = await ready(askSchool(listMyWork, {}));

    expect(work).toStrictEqual([]);

    await expect(
      changeSchool(handIn, { assignmentId, over: [""], text: "oi" }),
    ).resolves.toMatchObject({ reason: "notForYou" });

    await signInToSchool(mother);

    await expect(ready(askSchool(listChildren, {}))).resolves.toMatchObject([{ coming: [] }]);
  });

  it("is only for whoever teaches them to write", async () => {
    await save(ANITA, "syllabic");
    const asked = { personId: school.personId(ANITA) };

    const inClass = { classId: school.classId("1º B") };

    await expect(ready(askSchool(seeWritingRoad, asked))).resolves.toMatchObject({
      checks: [{ stageKey: "syllabic" }],
    });

    await expect(ready(askSchool(openClass, inClass))).resolves.toMatchObject({
      learnsToWrite: true,
    });

    await signInToSchool(mathTeacher);

    await expect(ready(askSchool(openClass, inClass))).resolves.toMatchObject({
      learnsToWrite: false,
    });

    await expect(askSchool(seeWritingRoad, asked)).resolves.toMatchObject({ data: null });

    await expect(askSchool(seeClassStages, inClass)).resolves.toMatchObject({ data: null });
  });

  it("is one check over a few days, and the next one says who moved", async () => {
    await school.within((db) =>
      db
        .update(tables.enrollments)
        .set({ gradeKey: "5" })
        .where(eq(tables.enrollments.id, school.enrollmentId(CAIO))),
    );

    await Promise.all([save(ANITA, "syllabic"), save(BRENO, "syllabic")]);
    vi.setSystemTime(NOW.getTime() + 2 * DAY);

    // One tap too low, put right the day after.
    await save(BRENO, "syllabic-alphabetic");

    const seen = await seeClass();

    expect(
      seen.students.map(({ isDone, isUp, stageKey }) => ({ isDone, isUp, stageKey })),
    ).toStrictEqual([
      { isDone: true, isUp: false, stageKey: "syllabic" },
      { isDone: true, isUp: false, stageKey: "syllabic-alphabetic" },
    ]);

    vi.setSystemTime(NOW.getTime() + 60 * DAY);
    await save(ANITA, "alphabetic");

    const later = await seeClass();

    expect(later.students).toMatchObject([
      { isDone: true, isUp: true, stageKey: "alphabetic" },
      { isDone: false, isUp: false, stageKey: "syllabic-alphabetic" },
    ]);

    const road = await ready(askSchool(seeWritingRoad, { personId: school.personId(ANITA) }));

    expect(road.checks.map(({ stageKey }) => stageKey)).toStrictEqual(["syllabic", "alphabetic"]);
  });
});

describe("how a grade writes, in Results", () => {
  afterEach(() => vi.useRealTimers());

  it("is where each stands in their last check, with nobody named", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const students = Array.from({ length: 6 }, (_, index) => [`Ana ${index}`, "Reis"] as const);

    const school = await makeOneSchool({
      classes: [{ grade: "1", name: "1º B", students, subjects: ["portuguese"] }],
      place: "BR",
      timeZone: "America/Sao_Paulo",
    });

    const classSubjectId = school.subjectId("1º B", "portuguese");

    const check = async (stageKeys: readonly string[]) => {
      for (const [index, stageKey] of stageKeys.entries()) {
        const enrollmentId = school.enrollmentId(students[index] ?? ["", ""]);

        // oxlint-disable-next-line no-await-in-loop -- One child after another, as a teacher does.
        await ready(changeSchool(saveStage, { classSubjectId, enrollmentId, stageKey }));
      }

      await tallyResults({ rowIds: [classSubjectId], schoolId: school.schoolId });
    };

    await check(Array.from(students, () => "pre-syllabic"));
    vi.setSystemTime(NOW.getTime() + 30 * DAY);

    await check(["syllabic", "syllabic", "syllabic", "alphabetic", "pre-syllabic", "pre-syllabic"]);

    const asked = { schoolId: school.schoolId, termKey: null };
    const results = await ready(askSchool(seeResults, { ...asked, measure: null }));

    expect(results.cells).toMatchObject([
      { gradeKey: "1", isWriting: true, share: null, subjectKey: "portuguese" },
    ]);

    const seePoints = async () => {
      const square = await ready(
        askSchool(seeResultSkills, { ...asked, gradeKey: "1", subjectKey: "portuguese" }),
      );

      return square.points;
    };

    const stands = [{ levels: [33, 50, 0, 17], name: null, up: 4 }];

    await expect(seePoints()).resolves.toMatchObject(stands);

    // What they did last counts last, whichever was set first.
    await school.within(async (db) => {
      const [first, second] = await db.query.assignments.findMany({
        columns: { createdAt: true, id: true },
        orderBy: { createdAt: "asc" },
        where: { classSubjectId },
      });

      await db
        .update(tables.assignments)
        .set({ createdAt: new Date((second?.createdAt.getTime() ?? 0) + DAY) })
        .where(eq(tables.assignments.id, first?.id ?? ""));

      await oweTallies(db, { assignmentIds: [first?.id ?? ""] });
    });

    await tallyResults({ rowIds: [classSubjectId], schoolId: school.schoolId });

    await expect(seePoints()).resolves.toMatchObject(stands);
  });
});
