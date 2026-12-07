import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { hasWritingProgress, readBlockPayload } from "../block-payload";
import { type PlannedBlock } from "../session-builder";

function staysFirst(block: StudySessionBlock): boolean {
  return (
    block.status !== "pending" ||
    block.startedAt !== null ||
    block.kind === "review" ||
    hasWritingProgress(readBlockPayload(block))
  );
}

export async function positionRefreshedBlocks({
  kept,
  planned,
  tx,
}: {
  kept: readonly StudySessionBlock[];
  planned: readonly PlannedBlock[];
  tx: TransactionClient;
}) {
  const leading = planned.findLastIndex((block) => block.payload.checkpoint?.unitCall) + 1;

  const insertion =
    Math.max(-1, ...kept.filter((block) => staysFirst(block)).map((block) => block.position)) + 1;

  const last = Math.max(-1, ...kept.map((block) => block.position));
  const moved = leading > 0 ? kept.filter((block) => block.position >= insertion) : [];

  if (moved.length > 0) {
    await tx.studySessionBlock.updateMany({
      data: { position: { increment: last + leading + 1 } },
      where: { id: { in: moved.map((block) => block.id) } },
    });

    await Promise.all(
      moved.map((block) =>
        tx.studySessionBlock.update({
          data: { position: block.position + leading },
          where: { id: block.id },
        }),
      ),
    );
  }

  return planned.map((block, index) => ({
    ...block,
    position: index < leading ? insertion + index : last + 1 + index,
  }));
}
