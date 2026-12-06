import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { EGE, EGE_ROW, EGE_WORDS } from "./_test-utils/ege-exam";
import { addExamWords, loadExamWords } from "./exam-words-store";

describe(addExamWords, () => {
  it("keeps the wording a text already has, and adds the ones it lacked", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const key = { exam: EGE, examBlueprintId, language: "en-US" };

    await addExamWords({ ...key, words: { Алгебра: "Algebra" } });

    const merged = await addExamWords({
      ...key,
      words: { Алгебра: "Algebra and analysis", Геометрия: "Geometry" },
    });

    expect(merged).toStrictEqual({ Алгебра: "Algebra", Геометрия: "Geometry" });

    await expect(loadExamWords({ examBlueprintId, language: "en" })).resolves.toStrictEqual(merged);
    await expect(loadExamWords({ examBlueprintId, language: "pt" })).resolves.toStrictEqual({});
  });

  it("gives two runs that word the same text at once the same wording", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const key = { exam: EGE, examBlueprintId, language: "en" };

    await Promise.all(
      ["Algebra", "Algebra I", "Algebra II"].map((wording) =>
        addExamWords({ ...key, words: { Алгебра: wording } }),
      ),
    );

    const [rows, kept] = await Promise.all([
      prisma.examBlueprintWords.count({ where: { examBlueprintId } }),
      loadExamWords({ examBlueprintId, language: "en" }),
    ]);

    expect(rows).toBe(1);
    expect(["Algebra", "Algebra I", "Algebra II"]).toContain(kept["Алгебра"]);
  });

  it("saves nothing of a batch that would make two of the exam's names one", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const key = { exam: EGE, examBlueprintId, language: "en" };

    await addExamWords({ ...key, words: { Алгебра: "Algebra" } });

    await expect(
      addExamWords({ ...key, words: { Векторы: "Vectors", Геометрия: "Algebra" } }),
    ).rejects.toThrow(/"Алгебра" and "Геометрия" are both written "Algebra"/u);

    await expect(loadExamWords({ examBlueprintId, language: "en" })).resolves.toStrictEqual({
      Алгебра: "Algebra",
    });
  });

  it("still adds words to an exam whose kept wording already made two names one", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);

    await prisma.examBlueprintWords.create({
      data: { examBlueprintId, language: "en", words: { Алгебра: "Maths", Геометрия: "Maths" } },
    });

    await expect(
      addExamWords({ exam: EGE, examBlueprintId, language: "en", words: EGE_WORDS }),
    ).resolves.toMatchObject({ Алгебра: "Maths", Векторы: "Vectors", Геометрия: "Maths" });
  });
});
