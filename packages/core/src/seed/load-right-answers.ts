import "server-only";
import { prisma } from "@zoonk/db";
import { type SeededToday } from "@zoonk/db/prisma/seed";
import { getStudyAnswerEvidence } from "../sessions/_utils/record-study-answer";
import { gradeSessionAnswer, parseSessionItem } from "../sessions/_utils/session-items";
import { getBlockItemIds, type readBlockPayload } from "../sessions/block-payload";

type BankItem = Parameters<typeof parseSessionItem>[0];

function toRightAnswer({
  blockId,
  item,
  placement,
}: {
  blockId: string;
  item: BankItem;
  placement: boolean;
}) {
  const question = parseSessionItem(item);

  if (!question) {
    return [];
  }

  const { correctAnswer } = gradeSessionAnswer({
    answer: { dontKnow: true },
    blockId,
    item: question,
  });

  return [
    {
      answer: correctAnswer,
      evidence: getStudyAnswerEvidence({ blank: false, placement }),
      itemId: item.id,
      skillId: item.skillId,
    },
  ];
}

export async function loadRightAnswers({
  blocks,
  today,
}: {
  blocks: readonly { payload: ReturnType<typeof readBlockPayload> }[];
  today: SeededToday;
}) {
  const itemIds = blocks.flatMap((block) => getBlockItemIds(block.payload));
  const items = await prisma.item.findMany({ where: { id: { in: itemIds } } });
  const byId = new Map(items.map((item) => [item.id, item]));

  return new Map(
    blocks.map((block, position) => [
      position,
      getBlockItemIds(block.payload).flatMap((itemId) => {
        const item = byId.get(itemId);
        const placement = block.payload.placementItemIds.includes(itemId);
        return item ? toRightAnswer({ blockId: today.blockId(position), item, placement }) : [];
      }),
    ]),
  );
}
