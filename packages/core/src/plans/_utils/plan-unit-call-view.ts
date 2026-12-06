import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import { getScenarioRegion } from "../../language/conversations/_utils/conversation-scenario";
import { isConversationGoal } from "../../language/conversations/_utils/planned-unit-calls";
import { conversationScenarioSchema } from "../../language/conversations/conversation-contract";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { readBlockPayload } from "../../sessions/block-payload";
import { type PlanUnitCallView } from "../plan-view-contract";
import { type PlanReadItem } from "./plan-read-projection";
import { readUnitCallFact } from "./selected-item-contract";

export async function readPlanUnitCalls({
  goal,
  items,
  session,
}: {
  goal: Goal;
  items: readonly PlanReadItem[];
  session: StudySessionRow | null;
}) {
  const { targetLanguage, userId } = goal;
  const views = new Map<string, Omit<PlanUnitCallView, "locked">>();

  if (!targetLanguage || !isConversationGoal(goal)) {
    return views;
  }

  const calls = items.flatMap((item) => {
    const fact = item.kind === "checkpoint" && readUnitCallFact(item.facts);
    return item.chapterId && fact ? [{ chapterId: item.chapterId, item }] : [];
  });

  if (calls.length === 0) {
    return views;
  }

  const level = await getSpeakingLevel({ goal, targetLanguage, userId });

  const scenarios = await prisma.conversationScenario.findMany({
    select: { chapterId: true, content: true },
    where: {
      chapterId: { in: calls.map(({ chapterId }) => chapterId) },
      level,
      targetRegion: getScenarioRegion(goal),
    },
  });

  const scenariosByChapter = new Map(
    scenarios.map(({ chapterId, content }) => [
      chapterId,
      conversationScenarioSchema.safeParse(content).data,
    ]),
  );

  const byPlanItem = new Map(
    session?.blocks.map((block) => [readBlockPayload(block).planItemId, block]),
  );

  for (const { chapterId, item } of calls) {
    const saved = byPlanItem.get(item.id);
    const frozen = saved && readBlockPayload(saved).checkpoint?.unitCall;
    const scenario = scenariosByChapter.get(chapterId);

    const block =
      saved && (saved.status === "active" || saved.status === "pending")
        ? { blockId: saved.id, sessionId: saved.sessionId }
        : undefined;

    views.set(`${item.phase}:${chapterId}`, {
      ...(block && { block }),
      characterName: frozen?.characterName ?? scenario?.character.name,
      minutes: CHECKPOINT_CALL_BLOCK_MINUTES,
      planItemId: item.id,
      scenarioTitle: frozen?.scenarioTitle ?? scenario?.title,
      state: item.status === "testedOut" ? "done" : item.status,
    });
  }

  return views;
}
