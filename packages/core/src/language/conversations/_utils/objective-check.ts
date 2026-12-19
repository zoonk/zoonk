import "server-only";
import { checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import { checkConversationObjectives } from "@zoonk/ai/tasks/language/conversation-objectives";
import { type LanguageConversation } from "@zoonk/db";
import { toError, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type ConversationTurn } from "../conversation-contract";
import { type SavedScenario } from "./conversation-view";

export type ObjectiveCheck = { goodbye: boolean; met: string[] };

export const NOTHING_FOUND: ObjectiveCheck = { goodbye: false, met: [] };

/**
 * `met` holds the newly met labels. A model failure leaves objectives unmet and the call going;
 * the call's review reads the whole transcript again.
 */
export async function runObjectiveCheck({
  row,
  scenario,
  turns,
  userId,
}: {
  row: Pick<
    LanguageConversation,
    "goalId" | "language" | "objectivesMet" | "targetLanguage" | "targetRegion"
  >;
  scenario: SavedScenario;
  turns: ConversationTurn[];
  userId: string;
}): Promise<ObjectiveCheck> {
  if (!turns.some((turn) => turn.speaker === "learner")) {
    return NOTHING_FOUND;
  }

  const analytics = {
    contentScope: "personal" as const,
    distinctId: userId,
    ...(row.goalId ? { goalId: row.goalId } : {}),
  };

  try {
    if (!scenario.objectives) {
      const { data } = await checkCallGoodbye({ analytics, turns });
      return { ...data, met: [] };
    }

    const open = scenario.objectives.filter(
      (objective) => !row.objectivesMet.includes(objective.label),
    );

    if (open.length === 0) {
      return NOTHING_FOUND;
    }

    const { data } = await checkConversationObjectives({
      analytics,
      characterNotes: scenario.characterBrief,
      exam: scenario.exam,
      learnerLanguage: row.language,
      objectives: open,
      situation: scenario.situation,
      targetLanguage: row.targetLanguage,
      targetRegion: row.targetRegion,
      turns,
    });

    return {
      goodbye: data.goodbye,
      met: [...new Set(data.met.map((objective) => objective.label))],
    };
  } catch (error) {
    logWarning("Checking a live call failed", withoutPayload(toError(error)));
    return NOTHING_FOUND;
  }
}
