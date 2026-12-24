import { prisma } from "@zoonk/db";

/** Review and practice scenarios have already taken the fight that ends each stage. */
export async function finishFightsFixture(planId: string) {
  const items = await prisma.orm.public.PlanItem.where({ planId }).all();
  const won = new Set(items.flatMap((item) => (item.kind === "boss" ? [item.stage] : [])));
  const stages = new Set(items.map((item) => item.stage)).difference(won);
  const position = Math.max(-1, ...items.map((item) => item.position)) + 1;

  await prisma.orm.public.PlanItem.where({ kind: "boss", planId }).updateAndCount({
    status: "done",
  });

  await prisma.orm.public.PlanItem.createAndCount(
    [...stages].map((stage, index) => ({
      kind: "boss" as const,
      planId,
      position: position + index,
      stage,
      status: "done" as const,
      titleSnapshot: "",
    })),
  );
}
