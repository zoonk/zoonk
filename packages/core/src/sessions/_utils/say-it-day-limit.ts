import { type TransactionClient } from "@zoonk/db";
import { readBlockPayload } from "../block-payload";
import { type PlannedBlock } from "../session-builder";

/**
 * A learner's study day holds one say-it in practice and one in review across all their goals.
 * Building reads the day before the write, so two goals saved at once can each place both; under
 * the learner lock, a block whose kind the day already holds keeps the questions it would replace.
 */
export async function keepSayItsWithinDay<Block extends Pick<PlannedBlock, "kind" | "payload">>({
  blocks,
  localDate,
  tx,
  userId,
}: {
  blocks: readonly Block[];
  localDate: Date;
  tx: TransactionClient;
  userId: string;
}): Promise<Block[]> {
  if (!blocks.some((block) => block.payload.sayIt)) {
    return [...blocks];
  }

  const saved = await tx.studySessionBlock.findMany({
    select: { kind: true, payload: true },
    where: { kind: { in: ["practice", "review"] }, session: { localDate, userId } },
  });

  const held = new Set(
    saved.filter((block) => readBlockPayload(block).sayIt).map((block) => block.kind),
  );

  return blocks.map((block) => {
    if (!block.payload.sayIt) {
      return block;
    }

    if (held.has(block.kind)) {
      return { ...block, payload: { ...block.payload, sayIt: undefined } };
    }

    held.add(block.kind);
    return block;
  });
}
