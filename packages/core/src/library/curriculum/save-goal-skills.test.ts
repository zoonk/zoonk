import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { linkGoalSkillPrerequisites } from "./save-goal-skills";

function graphSkill(key: string, prerequisites: string[] = []) {
  return { key, prerequisites };
}

async function listPrerequisiteIds(skillId: string): Promise<string[]> {
  const edges = await prisma.orm.public.SkillPrerequisite.where({ skillId }).all();
  return edges.map((edge) => edge.prerequisiteId).toSorted();
}

describe(linkGoalSkillPrerequisites, () => {
  it.each([48])("links a %i-skill graph", async (size) => {
    const rows = await Promise.all(Array.from({ length: size }, () => skillFixture()));
    const idsByKey = Object.fromEntries(rows.map((row, index) => [String(index), row.id]));

    const skills = rows.map((_, index) =>
      graphSkill(String(index), index > 0 ? [String(index - 1)] : []),
    );

    await linkGoalSkillPrerequisites({ idsByKey, skills });

    const edges = await prisma.orm.public.SkillPrerequisite.where((row) =>
      row.skillId.in(rows.map((entry) => entry.id)),
    ).all();

    expect(edges.map(({ skillId, prerequisiteId }) => ({ prerequisiteId, skillId }))).toStrictEqual(
      expect.arrayContaining(
        rows.slice(1).map((row, index) => ({ prerequisiteId: rows[index]?.id, skillId: row.id })),
      ),
    );

    expect(edges).toHaveLength(Math.max(0, size - 1));
  });

  it("rolls back every link if a skill disappeared before publication", async () => {
    const [first, second, previous] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    await prisma.orm.public.SkillPrerequisite.create({
      prerequisiteId: previous.id,
      skillId: first.id,
    });

    await expect(
      linkGoalSkillPrerequisites({
        idsByKey: {
          first: first.id,
          missing: randomUUID(),
          previous: previous.id,
          second: second.id,
        },
        skills: [graphSkill("first", ["second"]), graphSkill("missing", ["first"])],
      }),
    ).rejects.toThrow();

    await expect(listPrerequisiteIds(first.id)).resolves.toStrictEqual([previous.id]);
  });

  it("keeps the links another goal's graph saved between skills this graph resolved to", async () => {
    const [caseStudy, project, portfolio] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    await prisma.orm.public.SkillPrerequisite.create({
      prerequisiteId: project.id,
      skillId: caseStudy.id,
    });

    await linkGoalSkillPrerequisites({
      idsByKey: { "case-study": caseStudy.id, portfolio: portfolio.id, project: project.id },
      skills: [
        graphSkill("project"),
        graphSkill("portfolio"),
        graphSkill("case-study", ["portfolio"]),
      ],
    });

    await expect(listPrerequisiteIds(caseStudy.id)).resolves.toStrictEqual(
      [portfolio.id, project.id].toSorted(),
    );
  });

  it("keeps what each key of a skill learned in several courses lists", async () => {
    const [skill, first, second] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const createdAt = new Date("2026-01-01T00:00:00Z");

    await prisma.orm.public.SkillPrerequisite.create({
      createdAt,
      prerequisiteId: first.id,
      skillId: skill.id,
    });

    await linkGoalSkillPrerequisites({
      idsByKey: { first: first.id, second: second.id, skill: skill.id, "skill:math": skill.id },
      skills: [
        graphSkill("skill", ["first", "skill"]),
        graphSkill("skill:math", ["second"]),
        graphSkill("first"),
        graphSkill("second"),
      ],
    });

    await expect(listPrerequisiteIds(skill.id)).resolves.toStrictEqual(
      [first.id, second.id].toSorted(),
    );

    await expect(
      prisma.orm.public.SkillPrerequisite.where({
        prerequisiteId: first.id,
        skillId: skill.id,
      }).firstOrThrow(),
    ).resolves.toMatchObject({ createdAt });
  });
});
