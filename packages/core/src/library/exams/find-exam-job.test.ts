import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { db, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { blueprintStructure, subject } from "./_test-utils/exam-structure";
import { type ExamReading } from "./exam-reading";
import { findExamJob } from "./find-exam-job";

beforeEach(() => {
  vi.mocked(decideExamIdentity).mockReset();
  vi.mocked(decideExamIdentity).mockResolvedValue(null);
});

function toExam({ country, examId, name, ownerId }: ExamReading) {
  return { country, id: examId, name, ownerId };
}

/** One selection, with a notice read for each of `roles`; null is a reading of the whole notice. */
async function examReadFor(...roles: [string | null, ...(string | null)[]]) {
  const [role, ...others] = roles;
  const first = await examBlueprintFixture({ language: "pt", role });

  const rest = await Promise.all(
    others.map((other) =>
      examBlueprintFixture({ examId: first.examId, language: "pt", role: other }),
    ),
  );

  return { exam: toExam(first), readings: [first, ...rest] };
}

describe(findExamJob, () => {
  it("finds a job by its name, however it's spaced or joined, and no other job's notice", async () => {
    const { exam, readings } = await examReadFor("Auditor", "Técnico do Seguro Social");
    const languages = ["pt"];

    await expect(
      findExamJob({ exam, languages, role: "tecnico - seguro social" }),
    ).resolves.toMatchObject({ id: readings[1]?.id });

    await expect(findExamJob({ exam, languages, role: "Procurador" })).resolves.toBeNull();

    // Nobody searches the web again for a job the exam's own list answers.
    expect(decideExamIdentity).toHaveBeenCalledOnce();

    expect(decideExamIdentity).toHaveBeenCalledWith({
      candidates: [
        expect.objectContaining({ role: "Auditor" }),
        expect.objectContaining({ role: "Técnico do Seguro Social" }),
      ],
      request: expect.objectContaining({ name: exam.name, role: "Procurador" }),
    });
  });

  it("finds a job's specialty among the options its notice leaves to the candidate", async () => {
    const reading = await examBlueprintFixture({
      language: "pt",
      role: "Analista Legislativo",
      structure: blueprintStructure({
        subjects: [
          subject("Língua Portuguesa"),
          subject("Contabilidade", { choiceGroup: "Especialidade" }),
          subject("Engenharia Civil", { choiceGroup: "Especialidade" }),
        ],
      }),
    });

    const find = (role: string) => findExamJob({ exam: toExam(reading), languages: ["pt"], role });

    await expect(find("Analista Legislativo, Contabilidade")).resolves.toMatchObject({
      id: reading.id,
    });

    await expect(find("Técnico em Contabilidade")).resolves.toBeNull();
  });

  it("takes the job the model recognizes under a name the notice doesn't use", async () => {
    const { exam, readings } = await examReadFor("Auditor", "Técnico");
    const [auditor] = readings;

    vi.mocked(decideExamIdentity).mockResolvedValue({ id: auditor?.id ?? "", probability: 0.8 });

    await expect(findExamJob({ exam, languages: ["pt"], role: "Analista" })).resolves.toMatchObject(
      { id: auditor?.id },
    );
  });

  it("never hands someone who named a job the reading of a whole notice", async () => {
    const { exam, readings } = await examReadFor(null);

    await expect(findExamJob({ exam, languages: ["pt"], role: "Auditor" })).resolves.toBeNull();

    await expect(findExamJob({ exam, languages: ["pt"], role: null })).resolves.toMatchObject({
      id: readings[0]?.id,
    });

    expect(decideExamIdentity).not.toHaveBeenCalled();
  });

  it("finds a job by the name learners read it under", async () => {
    const physics = await examBlueprintFixture({ country: "RU", language: "ru", role: "Физика" });

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: physics.id,
        language: "en",
        words: { [physics.name]: "Unified State Exam", Физика: "Physics" },
      });

    await expect(
      findExamJob({ exam: toExam(physics), languages: ["en"], role: "physics" }),
    ).resolves.toMatchObject({ id: physics.id });
  });

  it("keeps the copy the goal already reads while it's current, so its open screens still save", async () => {
    const portuguese = await examBlueprintFixture({ language: "pt" });
    const exam = toExam(portuguese);
    const copy = { examId: exam.id, language: "en" };
    const english = await examBlueprintFixture(copy);

    const find = (linkedBlueprintId?: string) =>
      findExamJob({ exam, languages: ["pt"], linkedBlueprintId, role: null });

    await expect(find()).resolves.toMatchObject({ id: portuguese.id });
    await expect(find(english.id)).resolves.toMatchObject({ id: english.id });

    const past = await examBlueprintFixture({
      ...copy,
      examDate: new Date("2020-11-08"),
      language: "es",
    });

    await expect(find(past.id)).resolves.toMatchObject({ id: portuguese.id });
  });
});
