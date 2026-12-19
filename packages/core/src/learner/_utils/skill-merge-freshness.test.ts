import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { type CacheWrapper, compileCachedModule } from "../../_test-utils/compiled-cache";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { mergeSkillForAdmin } from "../../library/skills/merge-skill";
import { type readSkillSurvivors } from "../facts/skill-survivors";
import * as learnerSkill from "./update-learner-skill";

/** Main's cache in production: Admin's merge expires none of it, and private entries last one request. */
async function mainCache() {
  const shared = new Map<string, Promise<unknown>>();
  const request = new Map<string, Promise<unknown>>();

  const cache: CacheWrapper = (kind, id, _boundArgs, read, args) => {
    const entries = kind === "private" ? request : shared;
    const key = JSON.stringify([id, args]);
    const entry = entries.get(key) ?? read(...args);
    entries.set(key, entry);
    return entry;
  };

  const compiled = await compileCachedModule({
    cache,
    imports: { "../_utils/update-learner-skill": learnerSkill },
    source: new URL("../facts/skill-survivors.ts", import.meta.url),
  });

  return {
    nextRequest: () => request.clear(),
    readSkillSurvivors: compiled.readSkillSurvivors as typeof readSkillSurvivors,
  };
}

describe("skill merges across apps", () => {
  it("resolves a planned skill to its survivor after Admin merges it", async () => {
    const [duplicate, survivor] = await Promise.all([skillFixture(), skillFixture()]);
    const main = await mainCache();
    const read = async () => Object.fromEntries(await main.readSkillSurvivors([duplicate.id]));

    await expect(read()).resolves.toStrictEqual({});

    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) =>
        mergeSkillForAdmin({ approval, duplicateId: duplicate.id, survivorId: survivor.id }),
      ),
    ).resolves.toMatchObject({ status: "merged" });

    main.nextRequest();

    await expect(read()).resolves.toStrictEqual({ [duplicate.id]: survivor.id });
  });
});
