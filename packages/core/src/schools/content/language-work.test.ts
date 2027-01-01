import { db, eq, matching, tables } from "@zoonk/db";
import { storeLevelTestBankFixture } from "@zoonk/testing/fixtures/level-tests";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { TRIAL } from "../_test-utils/school-contracts";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { giveLanguageToClass } from "../courses/give-course";
import { claimOwedContent } from "./claim-owed-content";

/** A class that had some of a language before, in a school that owes what it needs written. Each test has its own language. */
async function askForCheck(targetLanguage: string, start: "check" | "first" = "check") {
  const school = await makeOneSchool({
    classes: [{ grade: "7", name: "7A", students: [["Ava", "Moss"]], subjects: [] }],
    contract: TRIAL,
  });

  const { schoolId } = school;

  const { classSubjectId: rowId } = await ready(
    changeSchool(giveLanguageToClass, { classId: school.classId("7A"), start, targetLanguage }),
  );

  const work = { kind: "writeLanguageLesson", rowId, schoolId, tries: 1 } as const;

  return {
    claim: () => claimOwedContent({ now: new Date(), owed: [work] }),
    readDue: () =>
      school.within((client) => client.query.schoolDues.findFirst({ where: { rowId } })),
    schoolId,
  };
}

const readClaims = (subjectKey: string) =>
  db.query.contentWritings.findMany({
    columns: { forecastUsd: true, language: true, organizationId: true, state: true },
    where: { piece: "levelTest", subjectKey },
  });

describe("the questions of a language's check", () => {
  beforeEach(async () => {
    await db
      .update(tables.contentWritings)
      .set({ state: "written" })
      .where(matching.contentWritings({ state: "writing" }));
  });

  it("are claimed once, by the first class of any school that asks for a pair without them", async () => {
    const [first, second] = [await askForCheck("ace"), await askForCheck("ace")];
    await Promise.all([first.claim(), first.claim()]);
    await second.claim();

    await expect(readClaims("ace")).resolves.toStrictEqual([
      { forecastUsd: 1.1, language: "en", organizationId: first.schoolId, state: "writing" },
    ]);
  });

  it("aren't asked for a pair that has them, or by a class new to the language", async () => {
    await storeLevelTestBankFixture({
      content: {
        questions: [
          {
            answerIndex: 0,
            id: "one",
            level: "A1",
            options: ["a", "b", "c", "d"],
            passage: "Hi",
            question: "?",
            skill: "reading",
          },
        ],
        speaking: [],
      },
      pair: { language: "en", targetLanguage: "ban" },
    });

    const [known, fresh] = [await askForCheck("ban"), await askForCheck("bem", "first")];
    await known.claim();
    await fresh.claim();

    await expect(readClaims("ban")).resolves.toStrictEqual([]);
    await expect(readClaims("bem")).resolves.toStrictEqual([]);
  });

  it("wait while the app writes them for a learner of its own", async () => {
    await db
      .insert(tables.languageLevelTests)
      .values({
        content: {},
        generatedAt: new Date(),
        language: "en",
        model: "",
        promptVersion: "",
        runId: "learner",
        targetLanguage: "bjn",
      });

    const school = await askForCheck("bjn");
    await school.claim();

    await expect(readClaims("bjn")).resolves.toStrictEqual([]);
    await expect(school.readDue()).resolves.toBeDefined();
  });

  it("wait for a school with nothing left to have them written", async () => {
    const school = await askForCheck("bug");

    await db
      .update(tables.organizationContracts)
      .set({ contentUsd: 1 })
      .where(eq(tables.organizationContracts.organizationId, school.schoolId));

    await school.claim();

    await expect(readClaims("bug")).resolves.toStrictEqual([]);

    const due = await school.readDue();

    expect(due?.dueAt.getTime()).toBeGreaterThan(Date.now() + MS_PER_DAY / 2);
  });
});
