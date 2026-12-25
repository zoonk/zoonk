import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { listOwedSkillLevels } from "./tag-skill-levels";

function languageSkill(attrs: Parameters<typeof skillFixture>[0] = {}) {
  return skillFixture({ level: "beginner", targetLanguage: "it", ...attrs });
}

function sharedGraphFixture(skillIds: readonly string[]) {
  return db
    .insert(tables.languageSkillGraphs)
    .values({
      generatedAt: new Date(),
      graph: {
        skills: skillIds.map((skillId) => ({
          area: "Italiano",
          lessons: 2,
          name: skillId,
          round: 0,
          skillId,
          weight: null,
        })),
      },
      model: "test",
      promptKey: randomUUID(),
      promptVersion: "test",
      runId: "test",
    })
    .returning()
    .then(foundRow);
}

describe(listOwedSkillLevels, () => {
  it("lists a shared graph's skills still owing a level or a mode, whether or not a plan uses them", async () => {
    const [levelOnly, untagged, tagged, unused] = await Promise.all([
      languageSkill({ cefrLevel: "A1" }),
      languageSkill(),
      languageSkill({ cefrLevel: "A2", mainMode: "listening" }),
      languageSkill(),
    ]);

    await sharedGraphFixture([levelOnly.id, untagged.id, tagged.id]);

    const skillIds = await listOwedSkillLevels();

    expect(skillIds).toStrictEqual(expect.arrayContaining([levelOnly.id, untagged.id]));
    expect(skillIds).not.toContain(tagged.id);
    expect(skillIds).not.toContain(unused.id);
  });
});
