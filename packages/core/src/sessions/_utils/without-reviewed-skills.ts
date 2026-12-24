import "server-only";
import {
  type Item,
  type StudySession,
  type StudySessionBlock,
  type TransactionClient,
  and,
  or,
  prisma,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { getBlockItemIds, readBlockPayload } from "../block-payload";

/** Reads project the filtered block; Start persists it under the learner and block locks. */
export async function withoutReviewedSkills({
  answeredItemIds,
  block,
  items,
  now,
  session,
  timeZone,
  tx = prisma,
}: {
  answeredItemIds?: ReadonlySet<string | null>;
  block: StudySessionBlock;
  items?: readonly Pick<Item, "id" | "skillId">[];
  now: Date;
  session: Pick<StudySession, "goalId" | "id" | "userId">;
  timeZone: string;
  tx?: TransactionClient;
}): Promise<StudySessionBlock> {
  if (block.kind !== "review" || block.status !== "active") {
    return block;
  }

  const payload = readBlockPayload(block);
  const skillIds = [...new Set(payload.capsules.flatMap((capsule) => capsule.skillIds))];

  if (skillIds.length === 0) {
    return block;
  }

  const today = getDateInTimeZone({ date: now, timeZone });

  const dayStart = getStartOfLocalDay({ localDate: today, timeZone });
  const tomorrow = new Date(today.getTime() + MS_PER_DAY);
  const dayEnd = getStartOfLocalDay({ localDate: tomorrow, timeZone });

  const [answers, questions] = await Promise.all([
    tx.orm.public.Attempt.where({ userId: session.userId })
      .where((attempt) =>
        and(
          attempt.skillId.in(skillIds),
          or(
            ...(answeredItemIds
              ? []
              : [and(attempt.fromLesson.eq(false), attempt.studySessionId.eq(session.id))]),
            and(
              attempt.answeredAt.gte(dayStart),
              attempt.answeredAt.lt(dayEnd),
              attempt.studySession.some((day) => day.goalId.neq(session.goalId)),
            ),
          ),
        ),
      )
      .select("itemId", "skillId", "studySessionId")
      .all(),
    items ??
      tx.orm.public.Item.where((row) =>
        row.id.in(payload.capsules.flatMap((capsule) => capsule.itemIds)),
      )
        .select("id", "skillId")
        .all(),
  ]);

  const reviewed = new Set(
    answers
      .filter((answer) => answer.studySessionId !== session.id)
      .map((answer) => answer.skillId),
  );

  if (reviewed.size === 0) {
    return block;
  }

  const answeredHere =
    answeredItemIds ??
    new Set(
      answers
        .filter((answer) => answer.studySessionId === session.id)
        .map((answer) => answer.itemId),
    );

  const removed = new Set(
    questions
      .filter((item) => reviewed.has(item.skillId) && !answeredHere.has(item.id))
      .map((item) => item.id),
  );

  if (removed.size === 0) {
    return block;
  }

  const capsules = payload.capsules
    .map((capsule) => ({
      ...capsule,
      itemIds: capsule.itemIds.filter((id) => !removed.has(id)),
      skillIds: capsule.skillIds.filter(
        (id) =>
          !reviewed.has(id) ||
          questions.some((item) => item.skillId === id && answeredHere.has(item.id)),
      ),
    }))
    .filter((capsule) => capsule.itemIds.length > 0);

  const next = { ...payload, capsules };

  return {
    ...block,
    payload: {
      ...next,
      skillIds: [
        ...new Set([
          ...payload.skillIds.filter((id) => !reviewed.has(id)),
          ...capsules.flatMap((capsule) => capsule.skillIds),
        ]),
      ],
    },
    status: getBlockItemIds(next).length === 0 ? "skipped" : block.status,
  };
}
