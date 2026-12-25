import { db, eq, matching, tables } from "@zoonk/db";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mergeIntoSharedCopy, uploadWithSharedCopyFixture } from "../../_test-utils/merged-upload";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { getStartMaterial, saveStartMaterial } from "./start-material";

describe("material attached before sending a goal", () => {
  it("restores the learner's uploads in order after a merge without spending another upload", async () => {
    const [learner, other, notes] = await Promise.all([
      userFixture(),
      userFixture(),
      sourceFixture({ extractedText: "Mitosis", kind: "upload", title: "Notes" }),
    ]);

    const [{ shared, upload }, link] = await Promise.all([
      uploadWithSharedCopyFixture(learner.id),
      learnerSourceFixture({ sourceId: notes.id, userId: learner.id }),
    ]);

    const input = { revision: null, sourceIds: [upload.id, notes.id, upload.id] };

    mockSession(learner.id);
    const saved = await saveStartMaterial(input);

    expect(saved.status).toBe("saved");

    await mergeIntoSharedCopy(upload);
    const reloaded = await countDatabaseStatements(getStartMaterial);

    expect(reloaded.writes).toBe(0);

    expect(reloaded.result?.sources).toStrictEqual([
      { id: shared.id, readStatus: "readable", title: shared.title },
      { id: notes.id, readStatus: "readable", title: notes.title },
    ]);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "upload", userId: learner.id })),
    ).resolves.toBe(0);

    mockSession(other.id);

    await expect(saveStartMaterial(input)).resolves.toStrictEqual({
      status: "materialUnavailable",
    });

    await expect(getStartMaterial()).resolves.toStrictEqual({ revision: null, sources: [] });

    mockGuestSession(learner.id);

    await expect(getStartMaterial()).resolves.toBeNull();
    await expect(saveStartMaterial(input)).resolves.toStrictEqual({ status: "unauthorized" });

    mockSession(learner.id);
    await db.delete(tables.learnerSources).where(eq(tables.learnerSources.id, link.id));

    await expect(getStartMaterial()).resolves.toMatchObject({ sources: [{ id: shared.id }] });
  });

  it("admits one concurrent save and prevents an older tab from restoring removed material", async () => {
    const learner = await userFixture();
    const notes = await sourceFixture({ kind: "upload" });
    await learnerSourceFixture({ sourceId: notes.id, userId: learner.id });
    mockSession(learner.id);
    const input = { revision: null, sourceIds: [notes.id] };
    const attempts = await Promise.all([saveStartMaterial(input), saveStartMaterial(input)]);

    expect(attempts.map(({ status }) => status).toSorted()).toStrictEqual(["conflict", "saved"]);

    const current = await getStartMaterial();
    const revision = current?.revision ?? null;

    await expect(saveStartMaterial({ revision, sourceIds: [] })).resolves.toMatchObject({
      status: "saved",
    });

    await expect(saveStartMaterial({ ...input, revision })).resolves.toStrictEqual({
      status: "conflict",
    });

    await expect(saveStartMaterial(input)).resolves.toStrictEqual({ status: "conflict" });
    await expect(getStartMaterial()).resolves.toMatchObject({ sources: [] });
  });
});
