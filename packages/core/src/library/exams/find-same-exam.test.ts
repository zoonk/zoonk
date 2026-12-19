import { randomUUID } from "node:crypto";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { buildExamIdentityKey } from "./exam-identity";
import { findSameExam } from "./find-same-exam";

async function examInTwoLanguages({ examDate = null }: { examDate?: Date | null } = {}) {
  const name = `ENEM${randomUUID().replaceAll("-", "")}`;
  const identityKey = buildExamIdentityKey({ country: "BR", name, ownerId: null, role: null });
  const copy = { country: "BR", identityKey, name };

  const [english, portuguese] = await Promise.all([
    examBlueprintFixture({ ...copy, examDate, language: "en" }),
    examBlueprintFixture({ ...copy, language: "pt" }),
  ]);

  const request = { board: null, country: "BR", language: "pt", name, ownerId: null, role: null };
  return { english, portuguese, request };
}

describe(findSameExam, () => {
  it("keeps the copy of the exam the goal already reads, so its open screens still save", async () => {
    const { english, portuguese, request } = await examInTwoLanguages();
    const search = { contentCountry: null, request, searchTerms: [] };

    await expect(findSameExam(search)).resolves.toMatchObject({ id: portuguese.id });

    await expect(findSameExam({ ...search, linkedBlueprintId: english.id })).resolves.toMatchObject(
      { id: english.id },
    );
  });

  it("moves the goal to the found copy when the one it reads is past its exam", async () => {
    const { english, portuguese, request } = await examInTwoLanguages({
      examDate: new Date("2020-11-08T00:00:00.000Z"),
    });

    await expect(
      findSameExam({
        contentCountry: null,
        linkedBlueprintId: english.id,
        request,
        searchTerms: [],
      }),
    ).resolves.toMatchObject({ id: portuguese.id });
  });

  it("never keeps another exam the goal read before", async () => {
    const { portuguese, request } = await examInTwoLanguages();
    const other = await examBlueprintFixture({ country: "BR", language: "en" });

    await expect(
      findSameExam({ contentCountry: null, linkedBlueprintId: other.id, request, searchTerms: [] }),
    ).resolves.toMatchObject({ id: portuguese.id });
  });
});
