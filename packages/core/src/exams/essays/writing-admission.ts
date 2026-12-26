import "server-only";
import {
  type MockExam,
  type StudySessionBlock,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { claimGuestShare } from "../../entitlements/_utils/guest-spend-budget";
import { ESSAY_GRADE_COST_MICROS } from "../../entitlements/limits";
import { getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { toIsoDate } from "../../plans/path/plan-date";
import { readBlockPayload } from "../../sessions/block-payload";
import { getWritingAttemptId } from "./_utils/writing-attempt-id";
import { writtenAnswerSchema } from "./writing-contract";

const DAILY_EXTRA_WRITES = 6;

export class InvalidWritingRewriteError extends Error {
  override name = "InvalidWritingRewriteError";

  constructor() {
    super("Rewriting requires the block's latest saved answer.");
  }
}

type WritingOwner = { blockId: string; previousAttemptId?: string } | { mockId: string };

export async function countWritingExtrasLeft({
  localDate,
  tx,
  userId,
}: {
  localDate: Date;
  tx: TransactionClient;
  userId: string;
}): Promise<number> {
  const used = await tx.$count(
    tables.writingAdmissions,
    matching.writingAdmissions({ extra: true, localDate: { eq: localDate }, userId }),
  );

  return Math.max(0, DAILY_EXTRA_WRITES - used);
}

export async function readWritingExtraLimit({
  localDate,
  tx,
  userId,
}: {
  localDate: Date;
  tx: TransactionClient;
  userId: string;
}): Promise<{ returnsOn: string; status: "limitReached" } | null> {
  const left = await countWritingExtrasLeft({ localDate, tx, userId });

  return left === 0
    ? { returnsOn: toIsoDate(addDays(localDate, 1)), status: "limitReached" }
    : null;
}

export function getWritingAdmissionId(owner: WritingOwner): string {
  const key = "blockId" in owner ? (owner.previousAttemptId ?? "first") : "mock";
  const questionId = "blockId" in owner ? owner.blockId : owner.mockId;
  return getAnswerAttemptId({ key, questionId, userId: "writing-admission" });
}

// The caller holds the usage lock and passes an owned target read in this transaction.
export async function admitWriting({
  extra,
  itemIds,
  localDate,
  owner,
  tx,
  userId,
}: {
  extra: boolean;
  itemIds: string[];
  localDate: Date;
  owner: { block: StudySessionBlock; previousAttemptId?: string } | { mock: MockExam };
  tx: TransactionClient;
  userId: string;
}): Promise<
  | { admissionId: string; status: "ready" }
  | { returnsOn: string; status: "limitReached" }
  | { status: "signUpRequired" }
> {
  const admissionId = getWritingAdmissionId(
    "block" in owner
      ? { blockId: owner.block.id, previousAttemptId: owner.previousAttemptId }
      : { mockId: owner.mock.id },
  );

  const target =
    "block" in owner
      ? blockAdmission({ block: owner.block, tx, userId })
      : mockAdmission({ mock: owner.mock, tx });

  const previousAttemptId = "block" in owner ? owner.previousAttemptId : undefined;

  if (target.currentId && !previousAttemptId) {
    return { admissionId: target.currentId, status: "ready" };
  }

  if (previousAttemptId && "checkRewrite" in target) {
    // This answer's rewrite, begun elsewhere, is joined while it's still being written; once it's
    // graded, a rewrite starts from that newer answer instead.
    if (target.currentId === admissionId && !(await target.isGraded(admissionId))) {
      return { admissionId, status: "ready" };
    }

    await target.checkRewrite(previousAttemptId, itemIds[0]);
  }

  const refusal = extra ? await readWritingExtraLimit({ localDate, tx, userId }) : null;

  if (refusal) {
    return refusal;
  }

  if (
    !(await claimGuestShare({
      costMicros: itemIds.length * ESSAY_GRADE_COST_MICROS,
      transaction: tx,
      userId,
    }))
  ) {
    return { status: "signUpRequired" };
  }

  await tx
    .insert(tables.writingAdmissions)
    .values({ extra, id: admissionId, itemIds, localDate, userId });

  await target.save(admissionId, itemIds);

  return { admissionId, status: "ready" };
}

function blockAdmission({
  block,
  tx,
  userId,
}: {
  block: StudySessionBlock;
  tx: TransactionClient;
  userId: string;
}) {
  const payload = readBlockPayload(block);
  const { writing } = payload;

  if (block.kind !== "produce" || !writing) {
    throw new Error("Writing admission requires an owned writing block.");
  }

  return {
    checkRewrite: async (previousAttemptId: string, itemId: string | undefined) => {
      const [askedItemId] = payload.itemIds;

      const previous = await tx.query.attempts.findFirst({
        where: {
          id: previousAttemptId,
          ...(askedItemId && { itemId: askedItemId }),
          studySessionId: block.sessionId,
          userId,
        },
      });

      const answered = writtenAnswerSchema.safeParse(previous?.answer);

      if (
        !answered.success ||
        answered.data.conditions.admissionId !== writing.admissionId ||
        itemId !== askedItemId
      ) {
        throw new InvalidWritingRewriteError();
      }
    },
    currentId: writing.admissionId,
    isGraded: async (admissionId: string) => {
      const [itemId] = payload.itemIds;

      return (
        itemId !== undefined &&
        (await tx.$count(
          tables.attempts,
          matching.attempts({ id: getWritingAttemptId({ admissionId, itemId }), userId }),
        )) > 0
      );
    },
    save: (admissionId: string, itemIds: string[]) =>
      tx
        .update(tables.studySessionBlocks)
        .set({
          payload: { ...payload, itemIds, writing: { ...writing, admissionId, draft: null } },
        })
        .where(eq(tables.studySessionBlocks.id, block.id))
        .returning({ id: tables.studySessionBlocks.id })
        .then(foundRow),
  };
}

function mockAdmission({ mock, tx }: { mock: MockExam; tx: TransactionClient }) {
  if (!isJsonObject(mock.conditions)) {
    throw new Error("Writing admission requires an owned mock.");
  }

  const conditions = mock.conditions;

  return {
    currentId: getString(conditions, "writingAdmissionId"),
    save: (writingAdmissionId: string) =>
      tx
        .update(tables.mockExams)
        .set({ conditions: { ...conditions, writingAdmissionId } })
        .where(eq(tables.mockExams.id, mock.id))
        .returning({ id: tables.mockExams.id })
        .then(foundRow),
  };
}
