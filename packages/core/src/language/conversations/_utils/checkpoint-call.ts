import "server-only";
import { db, foundRow, isUniqueConstraintError } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { isCallLocked } from "../../../checkpoints/_utils/call-access";
import { readBlockPayload } from "../../../sessions/block-payload";
import { type StartStudyBlockResult, startStudyBlock } from "../../../sessions/start-study-block";
import { type PreparingCall } from "../call-writing-contract";
import { type ConversationScenario } from "../conversation-contract";
import { getCheckpointMinutes } from "../conversation-rules";
import {
  findLanguageCheckpointBlock,
  resolveCheckpointCallScenario,
  toCheckpointScenarioUnit,
} from "./checkpoint-block";
import { toScenarioUnit } from "./conversation-scenario";
import { createConversation } from "./create-conversation";

export type CheckpointRefusal = Exclude<
  StartStudyBlockResult,
  { status: "needsChoice" | "notFound" | "preparing" | "ready" | "unauthorized" }
>;

type StartedCheckpointCall =
  | CheckpointRefusal
  | PreparingCall
  | { conversationId: string; sessionId: string; status: "ready" }
  | { status: "notFound" | "notLanguage" | "plusRequired" | "unauthorized" };

export async function findCheckpointBlock({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}) {
  const checkpoint = await findLanguageCheckpointBlock({ blockId, userId });

  if (checkpoint.status !== "ready") {
    return checkpoint;
  }

  const { block, goal, unit } = checkpoint;
  const { targetLanguage } = goal;

  if (!targetLanguage) {
    return { status: "notLanguage" as const };
  }

  if (await isCallLocked({ block, goalKind: goal.kind, userId })) {
    return { status: "plusRequired" as const };
  }

  return { block, checkpoint: { goal, targetLanguage, unit }, status: "ready" as const };
}

type Checkpoint = Extract<
  Awaited<ReturnType<typeof findCheckpointBlock>>,
  { status: "ready" }
>["checkpoint"];

export function findBlockConversation(blockId: string) {
  return db.query.languageConversations
    .findFirst({ columns: { id: true, userId: true }, where: { studyBlockId: blockId } })
    .then((row) => row ?? null);
}

async function createCheckpointConversation({
  block,
  checkpoint,
  level,
  scenario,
  userId,
}: {
  block: Parameters<typeof readBlockPayload>[0] & { id: string };
  checkpoint: Checkpoint;
  level: CefrLevel;
  scenario: ConversationScenario;
  userId: string;
}): Promise<string> {
  const { goal, targetLanguage, unit } = checkpoint;
  const details = readBlockPayload(block).checkpoint;

  try {
    const conversation = await createConversation({
      chapterId: unit.chapterId,
      goal,
      kind: details?.unitCall ? "practice" : "checkpoint",
      language: goal.language,
      level,
      minutes: details?.unitCall?.minutes ?? getCheckpointMinutes(level),
      scenario,
      studyBlockId: block.id,
      targetLanguage,
      userId,
    });

    return conversation.id;
  } catch (error) {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }

    const winner = foundRow(
      await db.query.languageConversations.findFirst({ where: { studyBlockId: block.id } }),
    );

    return winner.id;
  }
}

/** The scenario comes first, so a call still being written never starts the block's clock. */
export async function startCheckpointCall({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<StartedCheckpointCall> {
  const found = await findCheckpointBlock({ blockId, userId });

  if (found.status !== "ready") {
    return found;
  }

  const { checkpoint } = found;
  const sessionId = found.block.sessionId;
  const existing = await findBlockConversation(blockId);

  if (existing && existing.userId !== userId) {
    return { status: "notFound" };
  }

  const startBlock = async () => {
    const started = await startStudyBlock({ blockId, input: {}, sessionId });

    if (started.status === "preparing" || started.status === "needsChoice") {
      throw new Error(`Language checkpoint ${blockId} was treated as a scheduled mock.`);
    }

    return started;
  };

  if (existing) {
    const started = await startBlock();

    return started.status === "ready"
      ? { conversationId: existing.id, sessionId, status: "ready" }
      : started;
  }

  const { goal, targetLanguage, unit } = checkpoint;

  const { level, scenario, targetRegion } = await resolveCheckpointCallScenario({
    checkpoint: readBlockPayload(found.block).checkpoint,
    goal,
    targetLanguage,
    unit,
    userId,
  });

  if (!scenario) {
    if (found.block.status === "completed" || found.block.status === "skipped") {
      return { status: "blockFinished" };
    }

    const scenarioUnit = toScenarioUnit(toCheckpointScenarioUnit({ goal, targetLanguage, unit }));

    return {
      status: "preparing",
      writing: { kind: "unitScenario", level, targetRegion, unit: scenarioUnit, userId },
    };
  }

  const started = await startBlock();

  if (started.status !== "ready") {
    return started;
  }

  const conversationId = await createCheckpointConversation({
    block: found.block,
    checkpoint,
    level,
    scenario,
    userId,
  });

  return { conversationId, sessionId, status: "ready" };
}
