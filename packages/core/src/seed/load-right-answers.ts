import "server-only";
import { prisma } from "@zoonk/db";
import { type SeededToday } from "@zoonk/db/prisma/seed";
import { getStudyAnswerEvidence } from "../sessions/_utils/record-study-answer";
import { gradeSessionAnswer, parseSessionItem } from "../sessions/_utils/session-items";
import { getBlockItemIds, type readBlockPayload } from "../sessions/block-payload";

type BankItem = Parameters<typeof parseSessionItem>[0];

function toRightAnswer({ blockId, item }: { blockId: string; item: BankItem }) {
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
      evidence: getStudyAnswerEvidence({ blank: false }),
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
  const items = await prisma.orm.public.Item.where((row) => row.id.in(itemIds)).all();
  const byId = new Map(items.map((item) => [item.id, item]));

  return new Map(
    blocks.map((block, position) => [
      position,
      getBlockItemIds(block.payload).flatMap((itemId) => {
        const item = byId.get(itemId);
        return item ? toRightAnswer({ blockId: today.blockId(position), item }) : [];
      }),
    ]),
  );
}
