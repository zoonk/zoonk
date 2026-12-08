import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture, skillsFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { listExamCourses } from "./exam-library-skills";

const provenance = { generatedAt: new Date(), model: "test", promptVersion: "test", runId: "test" };

async function saveExamGraph(placed: readonly { courseId: string; skillId: string }[]) {
  const blueprint = await examBlueprintFixture({ language: "pt" });

  await prisma.examSkillGraph.create({
    data: {
      ...provenance,
      examBlueprintId: blueprint.id,
      graph: {
        phases: [{ milestone: "Base", name: "Base" }],
        skills: placed.map(({ courseId, skillId }) => ({
          area: "Área",
          courseIds: [courseId],
          lessons: 4,
          name: "Fixture skill",
          phase: 0,
          skillId,
          topics: [],
          weight: 3,
        })),
      },
      language: blueprint.language,
      runId: randomUUID(),
    },
  });
}

describe(listExamCourses, () => {
  it("lists each discipline other exams teach once, with the skills they teach in it, never a course they don't use", async () => {
    // A language of its own, so the courses other tests save never show up here.
    const language = `t${randomUUID().slice(0, 8)}`;
    const organization = await aiOrganizationFixture();
    const [owner, brand] = await Promise.all([userFixture(), organizationFixture()]);

    const course = (attrs: Partial<Parameters<typeof courseFixture>[0]> & { title: string }) =>
      courseFixture({
        language,
        normalizedTitle: normalizeString(attrs.title),
        organizationId: organization.id,
        visibility: "public",
        ...attrs,
      });

    const budget = await course({ title: "Administração Financeira e Orçamentária" });
    const budgetInPortugal = await course({ country: "PT", title: budget.title });
    const law = await course({ isPublished: false, title: "Direito Constitucional" });
    await course({ title: "Orçamento Público" });
    const otherLanguage = await course({ language: "en", title: "Public Budgeting" });
    const spanish = await course({ targetLanguage: "es", title: "Espanhol" });
    const brandBudget = await course({ organizationId: brand.id, title: budget.title });

    const own = await course({
      organizationId: null,
      title: "Meu curso",
      userId: owner.id,
      visibility: "private",
    });

    const [cycle, revenue, rights, brandSkill] = await skillsFixture(
      [
        "Analisar o ciclo orçamentário",
        "Classificar receitas públicas",
        "Aplicar direitos",
        "Montar o orçamento da marca",
      ],
      { language },
    );

    const merged = await skillFixture({ language, mergedIntoId: cycle?.id, name: "Ciclo" });

    const placements = {
      cycle: cycle?.id ?? "",
      revenue: revenue?.id ?? "",
      rights: rights?.id ?? "",
    };

    // Another organization's course of the same title lends the listed course none of its skills.
    await saveExamGraph([{ courseId: brandBudget.id, skillId: brandSkill?.id ?? "" }]);

    await saveExamGraph([
      { courseId: budget.id, skillId: placements.cycle },
      { courseId: budget.id, skillId: merged.id },
      { courseId: law.id, skillId: placements.rights },
      { courseId: otherLanguage.id, skillId: placements.rights },
    ]);

    await saveExamGraph([
      { courseId: budgetInPortugal.id, skillId: placements.revenue },
      { courseId: spanish.id, skillId: placements.rights },
      { courseId: own.id, skillId: placements.rights },
    ]);

    await expect(listExamCourses({ language })).resolves.toStrictEqual([
      {
        skills: ["Analisar o ciclo orçamentário", "Classificar receitas públicas"],
        title: "Administração Financeira e Orçamentária",
      },
      { skills: ["Aplicar direitos"], title: "Direito Constitucional" },
    ]);
  });
});
