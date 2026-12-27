import { eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool, signInWithSchoolSession } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listChildren } from "../families/list-children";
import { listMyWork } from "../student/list-my-work";
import { checkWork } from "../work/check-work";
import { handIn } from "../work/hand-in";
import { readWorkFile, storeStagePhoto } from "../work/store-work-file";
import { saveStage, showStages } from "./check-stage";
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
  let mother: Account;
  let subjectId: string;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    mother = await userFixture();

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
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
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

    const stored = await storeStagePhoto({
      classSubjectId: subjectId,
      enrollmentId: school.enrollmentId(ANITA),
      upload: { bytes: page, name: "page.png" },
    });

    const { workId } = await save(ANITA, "syllabic");
    const { workId: other } = await save(BRENO, "alphabetic");
    const name = "data" in stored ? (stored.data.files[0]?.name ?? "") : "";

    const openAsMother = async (id: string) => {
      await signInToSchool(mother);
      const { status } = await readWorkFile({ ifNoneMatch: null, name, workId: id });
      await school.signIn();
      return status;
    };

    await expect(seeAsMother()).resolves.toMatchObject({ data: null, status: "ready" });
    await expect(openAsMother(workId)).resolves.toBe("notFound");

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
    await expect(seeAsMother(BRENO)).resolves.toMatchObject({ status: "notFound" });
    await expect(openAsMother(other)).resolves.toBe("notFound");

    // A stage put right is another one, which nobody showed them.
    await save(ANITA, "syllabic-alphabetic");

    await expect(seeAsMother()).resolves.toMatchObject({ data: null });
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
