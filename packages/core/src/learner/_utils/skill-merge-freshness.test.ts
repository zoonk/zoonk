import { type Skill } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { passkeyFixture } from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { mockAdminSession } from "../../_test-utils/mock-session";
import { withApproval } from "../../_test-utils/staff-approval";
import { mergeSkillForAdmin } from "../../library/skills/merge-skill";
import { readSurvivorOf } from "./plan-library-rows";

// Vitest does not retain Next cache entries; model one that another app's invalidation cannot expire.
vi.mock("../../library/_utils/shared-rows", async (importOriginal) => {
  const actual = await importOriginal<{
    getMergedSkillRows: (ids: string[]) => Promise<Pick<Skill, "id" | "mergedIntoId">[]>;
  }>();

  const entries = new Map<string, ReturnType<typeof actual.getMergedSkillRows>>();

  return {
    ...actual,
    getMergedSkillRows: (ids: string[]) => {
      const key = JSON.stringify(ids);
      const entry = entries.get(key) ?? actual.getMergedSkillRows(ids);
      entries.set(key, entry);
      return entry;
    },
  };
});

describe("skill merges across apps", () => {
  it("resolves a planned skill to its survivor after Admin merges it", async () => {
    const [duplicate, survivor, admin] = await Promise.all([
      skillFixture(),
      skillFixture(),
      userFixture({ role: "admin" }),
    ]);

    const before = await readSurvivorOf([duplicate.id], "shared");

    expect(before(duplicate.id)).toBe(duplicate.id);

    mockAdminSession(admin.id);

    const key = await passkeyFixture(admin.id);

    await expect(
      withApproval(key, (approval) =>
        mergeSkillForAdmin({ approval, duplicateId: duplicate.id, survivorId: survivor.id }),
      ),
    ).resolves.toMatchObject({ status: "merged" });

    const after = await readSurvivorOf([duplicate.id], "shared");

    expect(after(duplicate.id)).toBe(survivor.id);
  });
});
