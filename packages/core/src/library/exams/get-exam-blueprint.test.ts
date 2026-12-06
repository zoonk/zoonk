import { randomUUID } from "node:crypto";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getExamBlueprint } from "./get-exam-blueprint";

describe(getExamBlueprint, () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("returns a blueprint read from private material only to its owner", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const blueprint = await examBlueprintFixture({
      identityKey: `private:${owner.id}:bioquimica-${randomUUID()}`,
      ownerId: owner.id,
      visibility: "private",
    });

    await expect(getExamBlueprint({ blueprintId: blueprint.id })).resolves.toBeNull();

    mockSession(other.id);

    await expect(getExamBlueprint({ blueprintId: blueprint.id })).resolves.toBeNull();

    mockSession(owner.id);

    await expect(getExamBlueprint({ blueprintId: blueprint.id })).resolves.toMatchObject({
      id: blueprint.id,
    });
  });

  it("returns null for unknown ids", async () => {
    await expect(getExamBlueprint({ blueprintId: "enem" })).resolves.toBeNull();
    await expect(getExamBlueprint({ blueprintId: randomUUID() })).resolves.toBeNull();
  });
});
