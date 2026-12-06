import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { describe, expect, it } from "vitest";
import { createSkill, setSkillsPrerequisites } from "./create-skill";

function skillInput(identityKey: string) {
  return {
    description: "Find what share of a total a part is",
    example: "12 of 48 is 25%",
    identityKey,
    language: "en",
    level: null,
    name: "Calculate a percentage",
    ownerId: null,
    provenance: {
      generatedAt: new Date(),
      model: "test/curriculum",
      promptVersion: "v1",
      runId: "r",
    },
    targetLanguage: null,
  };
}

describe(createSkill, () => {
  it("creates one skill per identity, even when two requests race", async () => {
    const identityKey = `test-skill-${randomUUID()}`;

    const results = await Promise.all([
      createSkill(skillInput(identityKey)),
      createSkill(skillInput(identityKey)),
    ]);

    expect(results[0].skill.id).toBe(results[1].skill.id);
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(results[0].skill).toMatchObject({ normalizedName: "calculate a percentage" });
  });

  it("keeps a private course's skill private to its owner", async () => {
    const owner = await userFixture();
    const identityKey = scopeIdentityKey({ key: `test-skill-${randomUUID()}`, ownerId: owner.id });

    const { skill } = await createSkill({ ...skillInput(identityKey), ownerId: owner.id });

    expect(skill).toMatchObject({ ownerId: owner.id, visibility: "private" });
  });

  it("refuses a public key for a private skill", async () => {
    const owner = await userFixture();

    await expect(
      createSkill({ ...skillInput(`test-skill-${randomUUID()}`), ownerId: owner.id }),
    ).rejects.toThrow("owner's key space");
  });
});

describe(setSkillsPrerequisites, () => {
  it("adds each prerequisite once and never the skill itself", async () => {
    const [skill, first, second] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const among = new Set<string>();

    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id, sourceSkillIds: [skill.id] });

    await setSkillsPrerequisites({
      among,
      prerequisitesBySkill: new Map([[skill.id, [first.id, skill.id]]]),
    });

    await setSkillsPrerequisites({
      among,
      prerequisitesBySkill: new Map([[skill.id, [first.id, second.id]]]),
    });

    const edges = await prisma.skillPrerequisite.findMany({ where: { skillId: skill.id } });

    expect(edges.map((edge) => edge.prerequisiteId).toSorted()).toStrictEqual(
      [first.id, second.id].toSorted(),
    );

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(saved).toMatchObject({ inputVersion: plan.inputVersion, version: plan.version });
    expect(saved.sourceVersion).toBeGreaterThan(plan.sourceVersion);
  });
});
