import { randomUUID } from "node:crypto";
import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { prepareSkillTagsBackfill } from "./skill-tags-backfill";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

function languageSkill(attrs: Parameters<typeof skillFixture>[0] = {}) {
  return skillFixture({ level: "beginner", targetLanguage: "it", ...attrs });
}

function sharedGraphFixture(skillIds: readonly string[]) {
  return prisma.languageSkillGraph.create({
    data: {
      generatedAt: new Date(),
      graph: {
        skills: skillIds.map((skillId) => ({
          area: "Italiano",
          lessons: 2,
          name: skillId,
          phase: 0,
          skillId,
          weight: null,
        })),
      },
      model: "test",
      promptKey: randomUUID(),
      promptVersion: "test",
      runId: "test",
    },
  });
}

describe(prepareSkillTagsBackfill, () => {
  it("counts with a staff read login, returns skills only with the repair scope, and refuses a learner", async () => {
    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(prepareSkillTagsBackfill({ apply: false })).resolves.toStrictEqual({
      owed: expect.any(Number),
      status: "preview",
    });

    await expect(prepareSkillTagsBackfill({ apply: true })).resolves.toStrictEqual({
      status: "missingScope",
    });

    await signInCli({ role: "user" });

    await expect(prepareSkillTagsBackfill({ apply: false })).resolves.toStrictEqual({
      status: "forbidden",
    });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(prepareSkillTagsBackfill({ apply: true })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("returns every shared graph's skill still owing a level or a mode, whether or not a plan uses it", async () => {
    await signInCli();

    const [levelOnly, untagged, tagged, unused] = await Promise.all([
      languageSkill({ cefrLevel: "A1" }),
      languageSkill(),
      languageSkill({ cefrLevel: "A2", mainMode: "listening" }),
      languageSkill(),
    ]);

    await sharedGraphFixture([levelOnly.id, untagged.id, tagged.id]);

    const result = await prepareSkillTagsBackfill({ apply: true });
    const skillIds = result.status === "apply" ? result.skillIds : [];

    expect(result).toMatchObject({ owed: skillIds.length, status: "apply" });
    expect(skillIds).toStrictEqual(expect.arrayContaining([levelOnly.id, untagged.id]));
    expect(skillIds).not.toContain(tagged.id);
    expect(skillIds).not.toContain(unused.id);
  });
});
