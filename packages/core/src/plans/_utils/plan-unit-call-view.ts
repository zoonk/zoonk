import "server-only";
import { type Goal, and, prisma } from "@zoonk/db";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import { getScenarioRegion } from "../../language/conversations/_utils/unit-scenario";
import { conversationScenarioSchema } from "../../language/conversations/conversation-contract";
import { readBlockPayload } from "../../sessions/block-payload";
import { type PathItem } from "../path/path-item";
import { type PlanUnitCallView } from "../plan-view-contract";

export async function readPlanUnitCalls({
  calls,
  goal,
  items,
}: {
  calls: boolean;
  goal: Goal;
  items: readonly PathItem[];
}): Promise<Map<string, PlanUnitCallView>> {
  const { targetLanguage, userId } = goal;

  const closers = items.flatMap((item) => {
    const { chapterId, facts } = item;

    return calls && item.kind === "checkpoint" && chapterId && facts?.unitCall
      ? [{ chapterId, item, minutes: facts.unitCall.minutes }]
      : [];
  });

  if (!targetLanguage || closers.length === 0) {
    return new Map();
  }

  const level = await getSpeakingLevel({ goal, targetLanguage, userId });

  const [scenarios, blocks] = await Promise.all([
    prisma.orm.public.ConversationScenario.where((row) =>
      and(
        row.chapterId.in(closers.map(({ chapterId }) => chapterId)),
        row.level.eq(level),
        row.targetRegion.eq(getScenarioRegion(goal)),
      ),
    )
      .select("chapterId", "content")
      .all(),
    prisma.orm.public.StudySessionBlock.where((row) =>
      and(
        row.kind.eq("checkpoint"),
        row.session.some((entry) => entry.goalId.eq(goal.id)),
        row.status.eq("active"),
      ),
    )
      .orderBy((row) => row.createdAt.asc())
      .all(),
  ]);

  const byChapter = new Map(
    scenarios.map(({ chapterId, content }) => [
      chapterId,
      conversationScenarioSchema.safeParse(content).data,
    ]),
  );

  const byItem = new Map(blocks.map((block) => [readBlockPayload(block).planItemId, block]));

  return new Map(
    closers.map(({ chapterId, item, minutes }) => {
      const saved = byItem.get(item.id);
      const frozen = saved && readBlockPayload(saved).checkpoint?.unitCall;
      const scenario = byChapter.get(chapterId);

      return [
        item.key,
        {
          ...(saved && { block: { blockId: saved.id, sessionId: saved.sessionId } }),
          characterName: frozen?.characterName ?? scenario?.character.name,
          minutes,
          planItemId: item.id,
          scenarioTitle: frozen?.scenarioTitle ?? scenario?.title,
          state: item.status === "testedOut" ? "done" : item.status,
        },
      ];
    }),
  );
}
