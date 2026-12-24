import { prisma } from "@zoonk/db";
import { plannedSkills } from "./goals";
import { skillFixture } from "./skills";

/** The goal's plan, made or kept, built from one skill so the learner can be shown it. */
export async function builtPlanFixture({ goalId }: { goalId: string }) {
  const graph = { skills: plannedSkills([await skillFixture()]) };

  return prisma.orm.public.Plan.upsert({
    conflictOn: ["goalId"],
    create: { goalId, graph, inputsKey: "stages:fixture" },
    update: { graph },
  });
}
