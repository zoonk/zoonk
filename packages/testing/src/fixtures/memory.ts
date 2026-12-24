import { type MemoryFact, type Milestone, prisma } from "@zoonk/db";
import { type FixtureAttrs, jsonAttrs } from "./_utils/fixture-attrs";

export async function memoryFactFixture(
  attrs: FixtureAttrs<MemoryFact, "sourceRef" | "profileAnswer"> & Pick<MemoryFact, "userId">,
) {
  return prisma.orm.public.MemoryFact.create({
    category: "goals",
    origin: "said",
    statement: "Wants to pass a test exam",
    ...jsonAttrs(attrs),
  });
}

export async function milestoneFixture(attrs: FixtureAttrs<Milestone> & Pick<Milestone, "userId">) {
  return prisma.orm.public.Milestone.create({
    key: `test-badge-${crypto.randomUUID()}`,
    kind: "badge",
    ...jsonAttrs(attrs),
  });
}
