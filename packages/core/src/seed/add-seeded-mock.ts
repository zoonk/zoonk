import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { seedId } from "@zoonk/db/prisma/seed/_utils/seed-id";
import { isJsonObject } from "@zoonk/utils/json";
import { parsePlanGraph } from "../plans/planner/plan-state";

const MOCK_MINUTES = 20;
const PASS_MARK = 4;
const RESERVE_PER_AREA = 45;

async function fillMockReserve({
  examBlueprintId,
  graph,
  language,
  tx,
}: Pick<Goal, "examBlueprintId" | "language"> & { graph: unknown; tx: TransactionClient }) {
  const { skills } = parsePlanGraph(graph);
  const areaOf = new Map(skills.map(({ area, skillId }) => [skillId, area]));
  const skillIds = [...areaOf.keys()];

  const templates = await tx.item.findMany({
    orderBy: { id: "asc" },
    where: {
      examBlueprintId,
      format: "multipleChoice",
      language,
      mockOnly: false,
      retiredAt: null,
      runId: "seed-v2",
      setId: null,
      skillId: { in: skillIds },
    },
  });

  const byArea = Map.groupBy(templates, ({ skillId }) => areaOf.get(skillId) ?? null);

  const reserve = [...byArea.values()].flatMap((questions) =>
    Array.from({ length: RESERVE_PER_AREA }).flatMap((_, index) => {
      const template = questions[index % questions.length];

      if (!template || !isJsonObject(template.content)) {
        return [];
      }

      const { content, difficulty, discrimination, format, id, model, promptVersion, skillId } =
        template;

      return [
        {
          content,
          difficulty,
          discrimination,
          examBlueprintId,
          format,
          id: seedId(`mock-reserve:${id}:${index}`),
          language,
          mockOnly: true,
          model,
          promptVersion,
          runId: "seed-mock-reserve",
          skillId,
        },
      ];
    }),
  );

  await tx.item.createMany({ data: reserve, skipDuplicates: true });
  return skillIds;
}

/** Adds the second ENEM practice paper to a private copy's current session. */
export function addSeededMock({
  goalId,
  sessionId,
  userId,
}: {
  goalId: string;
  sessionId?: string;
  userId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.goal.findUniqueOrThrow({ where: { id: goalId, userId } });

    const session = await tx.studySession.findFirstOrThrow({
      include: { blocks: { orderBy: { position: "desc" }, select: { position: true }, take: 1 } },
      orderBy: { localDate: "desc" },
      where: { goalId, id: sessionId, userId },
    });

    const plan = await tx.plan.findUniqueOrThrow({
      include: { items: { orderBy: { position: "desc" }, select: { position: true }, take: 1 } },
      where: { goalId },
    });

    const skillIds = await fillMockReserve({ ...goal, graph: plan.graph, tx });

    const planItem = await tx.planItem.create({
      data: {
        kind: "mock",
        phase: 0,
        planId: plan.id,
        position: (plan.items[0]?.position ?? -1) + 1,
        scheduledFor: session.localDate,
        titleSnapshot: "",
      },
    });

    const block = await tx.studySessionBlock.create({
      data: {
        estimatedMinutes: MOCK_MINUTES,
        kind: "checkpoint",
        payload: {
          checkpoint: {
            kind: "weekly",
            mock: true,
            mockIdentity: { day: 2, fullLength: false },
            passMark: PASS_MARK,
            phase: 0,
            rematch: false,
            timeLimitMinutes: MOCK_MINUTES,
          },
          extra: true,
          itemIds: [],
          planItemId: planItem.id,
          shufflesOptions: true,
          skillIds,
          title: goal.language === "pt" ? "Simulado" : "Mock exam",
        },
        position: (session.blocks[0]?.position ?? -1) + 1,
        sessionId: session.id,
      },
    });

    return { blockId: block.id, examBlueprintId: goal.examBlueprintId, planItemId: planItem.id };
  });
}
