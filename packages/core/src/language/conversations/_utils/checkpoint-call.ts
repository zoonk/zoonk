import "server-only";
import { isPrismaUniqueConstraintError, prisma } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { isPhaseChallengeLocked } from "../../../checkpoints/_utils/phase-challenge-access";
import { waitsInDay } from "../../../sessions/_utils/blocks-wait-in-day";
import { readBlockPayload } from "../../../sessions/block-payload";
import { getStoredBlockWait } from "../../../sessions/block-wait";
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

async function loadAccessibleCheckpoint({ blockId, userId }: { blockId: string; userId: string }) {
  const checkpoint = await findLanguageCheckpointBlock({ blockId, userId });

  if (checkpoint.status !== "ready") {
    return checkpoint;
  }

  const { targetLanguage } = checkpoint.goal;

  if (!targetLanguage) {
    return { status: "notLanguage" as const };
  }

  const { block, ...found } = checkpoint;

  if (await isPhaseChallengeLocked({ block, goalKind: found.goal.kind, userId })) {
    return { status: "plusRequired" as const };
  }

  return { ...found, status: "ready" as const, targetLanguage };
}

type CheckpointBlock = Extract<
  Awaited<ReturnType<typeof loadAccessibleCheckpoint>>,
  { status: "ready" }
>;

export async function findCheckpointBlock({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}) {
  const checkpoint = await loadAccessibleCheckpoint({ blockId, userId });

  if (checkpoint.status !== "ready") {
    return checkpoint;
  }

  const session = await prisma.studySession.findFirst({
    include: { blocks: true },
    where: { blocks: { some: { id: blockId } }, userId },
  });

  const block = session?.blocks.find((candidate) => candidate.id === blockId);

  return session && block
    ? { block, checkpoint, session, status: "ready" as const }
    : { status: "notFound" as const };
}

export function findBlockConversation(blockId: string) {
  return prisma.languageConversation.findUnique({
    select: { id: true, userId: true },
    where: { studyBlockId: blockId },
  });
}

async function createCheckpointConversation({
  block,
  checkpoint,
  level,
  scenario,
  userId,
}: {
  block: Parameters<typeof readBlockPayload>[0] & { id: string };
  checkpoint: CheckpointBlock;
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
      kind:
        details?.unitCall || details?.weeklyActivity === "conversation" ? "practice" : "checkpoint",
      language: goal.language,
      level,
      markChanged: true,
      minutes: details?.unitCall?.minutes ?? getCheckpointMinutes(level),
      scenario,
      studyBlockId: block.id,
      targetLanguage,
      userId,
    });

    return conversation.id;
  } catch (error) {
    if (!isPrismaUniqueConstraintError(error)) {
      throw error;
    }

    const winner = await prisma.languageConversation.findUniqueOrThrow({
      where: { studyBlockId: block.id },
    });

    return winner.id;
  }
}

/** What starting the block would refuse, read without starting it. */
async function findCheckpointRefusal({
  block,
  session,
}: Extract<
  Awaited<ReturnType<typeof findCheckpointBlock>>,
  { status: "ready" }
>): Promise<CheckpointRefusal | null> {
  if (block.status === "completed" || block.status === "skipped") {
    return { status: "blockFinished" };
  }

  const reason = (await waitsInDay(prisma, session.goalId))
    ? getStoredBlockWait({ block, blocks: session.blocks })
    : null;

  if (reason) {
    return { reason, status: "earlierFirst" };
  }

  return null;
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
  const sessionId = found.session.id;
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
    const scenarioUnit = toScenarioUnit(toCheckpointScenarioUnit({ goal, targetLanguage, unit }));

    return (
      (await findCheckpointRefusal(found)) ?? {
        status: "preparing",
        writing: { kind: "unitScenario", level, targetRegion, unit: scenarioUnit, userId },
      }
    );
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
