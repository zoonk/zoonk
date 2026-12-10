import "server-only";
import { type PlanItem, type TransactionClient } from "@zoonk/db";
import { getBossQuestionSkills } from "../checkpoint-minutes";
import { selectCheckpointItems } from "../checkpoint-rules";
import { loadBossRecordingItems } from "./boss-recordings";
import { loadCheckpointCandidates } from "./checkpoint-candidates";

export function isFinalBoss({
  boss,
  items,
}: {
  boss: Pick<PlanItem, "phase" | "position" | "kind">;
  items: readonly Pick<PlanItem, "phase" | "position" | "kind">[];
}): boolean {
  const lastPhase = Math.max(...items.map((item) => item.phase));
  const laterBoss = items.some((item) => item.kind === "boss" && item.position > boss.position);

  return boss.phase === lastPhase && !laterBoss;
}

export async function loadBossQuestions({
  examBlueprintId,
  listeningSkillIds,
  skillIds,
  tx,
  userId,
}: {
  examBlueprintId: string | null;
  listeningSkillIds: ReadonlySet<string>;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<{ itemIds: string[]; skillIds: string[] }> {
  const asked = getBossQuestionSkills({ listeningSkillIds, skillIds });

  if (asked.recordings) {
    const itemIds = await loadBossRecordingItems({
      examBlueprintId,
      skillIds: asked.skillIds,
      tx,
      userId,
    });

    return { itemIds, skillIds: asked.skillIds };
  }

  const candidates = await loadCheckpointCandidates({
    examBlueprintId,
    skillIds: asked.skillIds,
    tx,
    userId,
  });

  return {
    itemIds: selectCheckpointItems({ candidates, skillIds: asked.skillIds }),
    skillIds: asked.skillIds,
  };
}
