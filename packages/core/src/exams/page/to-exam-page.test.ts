import { db, foundRow, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { type ExamEdition } from "../../library/exams/blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { loadExamEntries } from "../../library/exams/load-exam-entries";
import { toExamPage } from "./to-exam-page";

async function readPage(examId: string) {
  const exam = foundRow((await loadExamEntries({ examId, language: "en" })) ?? undefined);
  return toExamPage({ exam, now: new Date() });
}

function examDay(date: string): ExamEdition["dates"][number] {
  const citation = { passage: "…", sourceId: "n" };
  return { citation, date, kind: "exam", label: "Exam", startTime: null };
}

/** When the page says an exam with this edition is next, and was last. */
async function readDays(edition: Partial<ExamEdition>) {
  const { examId } = await examBlueprintFixture({
    edition: { ...EMPTY_BLUEPRINT_CONTENT.edition, ...edition },
    language: "en",
    structure: blueprintStructure({ subjects: [subject("Law")] }),
  });

  const { examDate, lastYear } = await readPage(examId);
  return { examDate, lastYear };
}

describe(toExamPage, () => {
  it("lists a choice that sits inside a subject, and no other part of one", async () => {
    const { examId } = await examBlueprintFixture({
      language: "en",
      structure: blueprintStructure({
        subjects: [
          subject("Languages", { questions: 45 }),
          subject("Literature", { partOf: "Languages" }),
          subject("English", { choiceGroup: "Foreign language", partOf: "Languages" }),
          subject("Spanish", { choiceGroup: "Foreign language", partOf: "Languages" }),
        ],
      }),
    });

    const [part] = (await readPage(examId)).parts;

    expect(part?.subjects.map(({ name }) => name)).toStrictEqual(["Languages"]);

    expect(part?.choices).toMatchObject([
      { name: "Foreign language", options: [{ name: "English" }, { name: "Spanish" }], take: 1 },
    ]);
  });

  it("says once what every job shares, and under each job what only its notice says", async () => {
    const auditor = await examBlueprintFixture({
      board: "Cebraspe",
      language: "en",
      role: "Auditor",
      structure: blueprintStructure({ subjects: [subject("Law"), subject("Economics")] }),
    });

    await examBlueprintFixture({
      board: "FGV",
      examId: auditor.examId,
      language: "en",
      role: "Clerk",
      structure: blueprintStructure({ subjects: [subject("Writing")] }),
    });

    const page = await readPage(auditor.examId);

    expect(page.board).toBeNull();

    expect(page.jobs).toMatchObject([
      { board: "Cebraspe", name: "Auditor", parts: [{ subjects: [{ name: "Law" }, {}] }] },
      { board: "FGV", name: "Clerk", parts: [{ name: null, subjects: [{ name: "Writing" }] }] },
    ]);

    // Installed apps list parts alone.
    expect(page.parts.map(({ name }) => name)).toStrictEqual(["Auditor", "Clerk"]);
  });

  it("gives each job of a notice read for all of them its own subjects beside everyone's", async () => {
    const { examId } = await examBlueprintFixture({
      edition: { ...EMPTY_BLUEPRINT_CONTENT.edition, jobs: ["Auditor", "Clerk"] },
      language: "en",
      structure: blueprintStructure({
        subjects: [
          subject("Ethics"),
          subject("Auditor", { choiceGroup: "Job", topics: ["Audits"] }),
          subject("Clerk", { choiceGroup: "Job", topics: ["Filing"] }),
          subject("Essay (Auditor)", { onlyFor: ["Auditor"] }),
        ],
      }),
    });

    const { jobs } = await readPage(examId);

    expect(
      jobs.map(({ name, parts }) => ({
        name,
        subjects: parts.flatMap((part) =>
          part.subjects.map((item) => ({ name: item.name, onlyFor: item.onlyFor })),
        ),
      })),
    ).toStrictEqual([
      {
        name: "Auditor",
        subjects: [
          { name: "Ethics", onlyFor: [] },
          { name: "Auditor", onlyFor: [] },
          { name: "Essay", onlyFor: [] },
        ],
      },
      {
        name: "Clerk",
        subjects: [
          { name: "Ethics", onlyFor: [] },
          { name: "Clerk", onlyFor: [] },
        ],
      },
    ]);
  });

  it("says when the exam was last held, and only while no day is ahead", async () => {
    const thisYear = new Date().getFullYear();
    const ahead = `${thisYear + 1}-11-08`;

    await expect(
      Promise.all([
        readDays({ year: 2024 }),
        readDays({ dates: [examDay("2025-11-09"), examDay("2025-11-16")], year: 2025 }),
        readDays({ dates: [examDay("2025-11-09"), examDay(ahead)], year: 2025 }),
        readDays({ year: thisYear }),
      ]),
    ).resolves.toStrictEqual([
      { examDate: null, lastYear: 2024 },
      { examDate: null, lastYear: 2025 },
      { examDate: ahead, lastYear: null },
      { examDate: null, lastYear: null },
    ]);
  });

  it("gives each job its own pay, whatever language its name is read in, and the page none they don't share", async () => {
    const stated = {
      amount: 22_921.71,
      citation: { passage: "…", sourceId: "n" },
      currency: "BRL",
    };

    const { examId, id } = await examBlueprintFixture({
      edition: {
        ...EMPTY_BLUEPRINT_CONTENT.edition,
        jobs: ["Auditor-Fiscal", "Analista"],
        pay: {
          checkedAt: "2027-01-01T00:00:00.000Z",
          documents: {},
          jobs: [
            { job: "Analista", stated: null },
            { job: "Auditor-Fiscal", stated: { ...stated, per: "month" } },
          ],
        },
      },
      language: "pt",
      structure: blueprintStructure({
        subjects: [
          subject("Auditor-Fiscal", { choiceGroup: "Cargo" }),
          subject("Analista", { choiceGroup: "Cargo" }),
        ],
      }),
    });

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: id,
        language: "en",
        words: { Analista: "Analyst", "Auditor-Fiscal": "Tax Auditor", Cargo: "Job" },
      });

    const page = await readPage(examId);

    expect(page.jobs.map(({ name, pay }) => ({ name, pay }))).toStrictEqual([
      { name: "Tax Auditor", pay: { amount: 22_921.71, currency: "BRL", per: "month" } },
      { name: "Analyst", pay: null },
    ]);

    expect(page.pay).toBeNull();
  });
});
