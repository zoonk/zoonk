import { type MemoryFact, type Milestone, prisma } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

export async function memoryFactFixture(
  attrs: FixtureAttrs<MemoryFact, "sourceRef" | "profileAnswer"> & Pick<MemoryFact, "userId">,
) {
  return prisma.memoryFact.create({
    data: { category: "goals", origin: "said", statement: "Wants to pass a test exam", ...attrs },
  });
}

export async function milestoneFixture(attrs: FixtureAttrs<Milestone> & Pick<Milestone, "userId">) {
  return prisma.milestone.create({
    data: { key: `test-badge-${crypto.randomUUID()}`, kind: "badge", ...attrs },
  });
}
