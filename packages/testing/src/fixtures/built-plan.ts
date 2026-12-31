import { db, foundRow, tables } from "@zoonk/db";
import { plannedSkills } from "./goals";
import { skillFixture } from "./skills";

/** The goal's plan, made or kept, built from one skill so the learner can be shown it. */
export async function builtPlanFixture({ goalId }: { goalId: string }) {
  const graph = { skills: plannedSkills([await skillFixture()]) };

  return db
    .insert(tables.plans)
    .values({ goalId, graph, inputsKey: "stages:3:fixture" })
    .onConflictDoUpdate({ set: { graph }, target: tables.plans.goalId })
    .returning()
    .then(foundRow);
}
