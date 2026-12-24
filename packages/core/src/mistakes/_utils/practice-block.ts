import "server-only";
import {
  type Mistake,
  type TransactionClient,
  and,
  found,
  jsonAt,
  prisma,
  related,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readBlockPayload } from "../../sessions/block-payload";
import { loadMistakeReplays } from "../mistake-replay";
import { readPracticeMistakeId } from "./practice-claim";
import { openVisibleMistakeWhere } from "./visible-mistake";

export async function findPracticeBlock({
  blockId,
  learner: { organizationId, userId },
}: {
  blockId: string;
  learner: LearnerScope;
}) {
  if (!isUuid(blockId)) {
    return null;
  }

  const block = await prisma.orm.public.StudySessionBlock.where({ id: blockId })
    .where((row) => row.session.some({ userId }))
    .with(
      (query) =>
        organizationId &&
        query.where((row) => row.session.some((day) => day.goal.some({ organizationId }))),
    )
    .include("session", (sessions) => sessions.include("goal"))
    .first();

  if (!block) {
    return null;
  }

  const { mistakeIds } = readBlockPayload(block);
  return mistakeIds.length > 0 ? { block, mistakeIds, session: related(block.session) } : null;
}

/**
 * An answer that couldn't be checked saves no attempt, and a mistake the app can't show is left out
 * of the run, so the block records that its run served the mistake; it never fixes the mistake or
 * counts as an answer.
 */
export async function markUncheckedBlockMistakes({
  blockId,
  mistakeIds,
  userId,
}: {
  blockId: string;
  mistakeIds: string[];
  userId: string;
}): Promise<void> {
  if (mistakeIds.length === 0) {
    return;
  }

  await writeLearnerChange({ userId }, async (tx) => {
    const changed = await addUncheckedBlockMistakes(tx, { blockId, mistakeIds, userId });
    return changed ? null : unchanged(null);
  });
}

/** Inside the caller's learner write; false when the block has nothing new to record. */
export async function addUncheckedBlockMistakes(
  tx: TransactionClient,
  { blockId, mistakeIds, userId }: { blockId: string; mistakeIds: string[]; userId: string },
): Promise<boolean> {
  const block = await tx.orm.public.StudySessionBlock.where((row) =>
    and(
      row.id.eq(blockId),
      row.session.some((entry) => entry.userId.eq(userId)),
      row.status.eq("active"),
    ),
  ).first();

  const payload = block ? readBlockPayload(block) : null;

  const added = [...new Set(mistakeIds)].filter(
    (id) => payload?.mistakeIds.includes(id) && !payload.uncheckedMistakeIds.includes(id),
  );

  if (!block || !payload || added.length === 0) {
    return false;
  }

  await found(
    tx.orm.public.StudySessionBlock.where({ id: block.id }).updateAll({
      payload: { ...payload, uncheckedMistakeIds: [...payload.uncheckedMistakeIds, ...added] },
    }),
  );

  return true;
}

/** The block's mistakes its run hasn't asked yet, on whatever day the run asked the others. */
export async function loadPendingBlockMistakes({
  blockId,
  mistakeIds,
  userId,
}: {
  blockId: string;
  mistakeIds: string[];
  userId: string;
}): Promise<{ mistakes: Mistake[]; replays: Awaited<ReturnType<typeof loadMistakeReplays>> }> {
  if (mistakeIds.length === 0) {
    return { mistakes: [], replays: new Map() };
  }

  const [open, attempts] = await Promise.all([
    prisma.orm.public.Mistake.where(openVisibleMistakeWhere)
      .where((row) => and(row.id.in(mistakeIds), row.userId.eq(userId)))
      .all(),
    prisma.orm.public.Attempt.where((row, tools) =>
      and(
        jsonAt(tools, row.answer, ["practiceBlockId"]).eq(blockId),
        row.studySessionId.isNull(),
        row.userId.eq(userId),
      ),
    )
      .select("answer")
      .all(),
  ]);

  const answered = new Set(attempts.map((attempt) => readPracticeMistakeId(attempt.answer)));
  const byId = new Map(open.map((mistake) => [mistake.id, mistake]));

  const ordered = mistakeIds
    .map((id) => (answered.has(id) ? undefined : byId.get(id)))
    .filter((mistake): mistake is Mistake => mistake !== undefined);

  return { mistakes: ordered, replays: await loadMistakeReplays({ mistakes: ordered, userId }) };
}
