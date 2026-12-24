import { type MemoryFact, type Milestone, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

export async function memoryFactFixture(
  attrs: FixtureAttrs<MemoryFact, "sourceRef" | "profileAnswer"> & Pick<MemoryFact, "userId">,
) {
  return db
    .insert(tables.memoryFacts)
    .values({ category: "goals", origin: "said", statement: "Wants to pass a test exam", ...attrs })
    .returning()
    .then(foundRow);
}

export async function milestoneFixture(attrs: FixtureAttrs<Milestone> & Pick<Milestone, "userId">) {
  return db
    .insert(tables.milestones)
    .values({ key: `test-badge-${crypto.randomUUID()}`, kind: "badge", ...attrs })
    .returning()
    .then(foundRow);
}
