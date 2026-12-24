import "server-only";
import { type SpokenTake, type TransactionClient, and, countRows, jsonAt } from "@zoonk/db";
import { isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { isUuid } from "@zoonk/utils/uuid";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag, getUserProgressCacheTag } from "../cache/tags";
import { pronunciationAnswerSchema } from "../language/pronunciation/_utils/record-pronunciation-answer";
import { nextPronunciationDay } from "../language/pronunciation/pronunciation-rules";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { addUncheckedBlockMistakes } from "../mistakes/_utils/practice-block";
import { DISPUTED_REVIEW_GRADE } from "./_utils/held-takes";
import { getRecordingOfferStart, keptRecordingsWhere } from "./_utils/kept-recordings";
import {
  type DisputeSpokenTakeResult,
  MAX_STORED_SPOKEN_TAKES,
  type SpokenTakeDispute,
} from "./spoken-take-contract";

/** A recording previously requested stays wanted through its retention window. */
async function readRecordingWish(
  tx: TransactionClient,
  take: Pick<SpokenTake, "disputedAt" | "sharedAt" | "userId">,
  now: Date,
): Promise<SpokenTakeDispute["recording"]> {
  if (take.disputedAt && take.disputedAt < getRecordingOfferStart(now)) {
    return "notWanted";
  }

  if (take.sharedAt) {
    return "wanted";
  }

  if (!isPrivateBlobStoreConfigured()) {
    return "notWanted";
  }

  const kept = await countRows(
    tx.orm.public.SpokenTake.where(keptRecordingsWhere(take.userId, now)),
  );

  return kept < MAX_STORED_SPOKEN_TAKES ? "wanted" : "notWanted";
}

/** A wrong spoken take the learner's next step already counted. */
function findCountedTake(
  tx: TransactionClient,
  { takeId, userId }: { takeId: string; userId: string },
) {
  return tx.orm.public.Attempt.where((row, tools) =>
    and(
      jsonAt(tools, row.answer, ["kind"]).eq("spoken"),
      row.id.eq(takeId),
      row.isCorrect.eq(false),
      row.userId.eq(userId),
    ),
  )
    .select("id")
    .first();
}

type Disputed = (SpokenTakeDispute | { status: "notFound" }) & {
  disputedNow?: Pick<SpokenTake, "language" | "surface">;
};

async function deferDisputedReview(tx: TransactionClient, take: SpokenTake, now: Date) {
  const answer = pronunciationAnswerSchema.safeParse(take.context);

  if (!answer.success) {
    return;
  }

  const dueAt = nextPronunciationDay({ now, timeZone: answer.data.timeZone });

  await tx.orm.public.PronunciationReview.where((row) =>
    and(row.dueAt.lt(dueAt), row.id.eq(take.questionId), row.userId.eq(take.userId)),
  ).updateAndCount({ dueAt });
}

/**
 * "I said it right" on a wrong take that hasn't counted yet: it never counts, so no answer,
 * mistake, word to practice or lower score comes from it. A day block's replay stops asking
 * that mistake and a due pronunciation review waits until the next local day.
 * Only the signed-in learner's own held take; the learner's lock orders it against
 * the write that would count the take, so exactly one of them wins. A repeat answers the same.
 */
export async function disputeSpokenTake({
  takeId,
}: {
  takeId: string;
}): Promise<DisputeSpokenTakeResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!isUuid(takeId)) {
    return { status: "notFound" };
  }

  const { userId } = learner;

  const result = await writeLearnerChange<Disputed>({ userId }, async (tx) => {
    const take = await tx.orm.public.SpokenTake.where({ id: takeId, userId }).first();

    if (!take || (take.surface === "replay" && !take.disputedAt)) {
      const counted = await findCountedTake(tx, { takeId, userId });

      if (counted) {
        return unchanged<Disputed>({ recording: "notWanted", status: "counted" });
      }
    }

    if (!take) {
      return unchanged<Disputed>({ status: "notFound" });
    }

    const now = new Date();

    if (take.disputedAt) {
      return unchanged<Disputed>({
        recording: await readRecordingWish(tx, take, now),
        status: "disputed",
      });
    }

    await tx.orm.public.SpokenTake.where({ disputedAt: null, id: take.id }).updateAndCount({
      disputedAt: now,
    });

    if (take.surface === "replay" && take.practiceBlockId) {
      await addUncheckedBlockMistakes(tx, {
        blockId: take.practiceBlockId,
        mistakeIds: [take.questionId],
        userId,
      });
    }

    if (take.surface === "review") {
      await tx.orm.public.ModelGrade.upsert({
        create: { id: take.id, questionId: take.questionId, result: DISPUTED_REVIEW_GRADE, userId },
        update: { result: DISPUTED_REVIEW_GRADE },
      });

      await deferDisputedReview(tx, take, now);
    }

    return {
      disputedNow: { language: take.language, surface: take.surface },
      recording: await readRecordingWish(tx, take, now),
      status: "disputed",
    };
  });

  const { disputedNow, ...answer } = result;

  if (disputedNow) {
    revalidateCacheTags([getLearnerModelCacheTag(userId), getUserProgressCacheTag(userId)]);

    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Spoken Take Disputed",
            properties: { surface: disputedNow.surface, target_language: disputedNow.language },
          },
        ],
        userId,
      }),
    );
  }

  return answer;
}
