import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { after } from "next/server";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../../cache/tags";
import { startFollowUps } from "../../../follow-ups/follow-up-starter";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { getMockVerdicts } from "./grade-mock";
import { isHandedIn } from "./handed-in-mock";
import { loadMockPlanOffers } from "./mock-adapt";
import { type KnownMockReads } from "./mock-view-parts";
import { type MockSitting, type OwnedMock, findMockSitting, hasTimeRunOutAway } from "./owned-mock";
import {
  type GradedPaper,
  type HandInReads,
  gradeSitting,
  readHandIn,
  withSectionTimeout,
} from "./score-mock";
import { listHandInEssayWork } from "./settled-mock-work";

type HandInStatus = "expired" | "finished" | "notRunning";

/** What a hand-in answered, with the sitting it closed and what it read, so its view reads neither again. */
export type HandIn = { closed: MockSitting | null; known: KnownMockReads; status: HandInStatus };

/** Which drafts were graded: a save that lands while the hand-in waits for the lock changes it. */
function getDraftsFingerprint(mock: Pick<MockSitting, "answers">): string {
  const drafts = mock.answers.map((draft) => `${draft.itemId}:${draft.revision ?? ""}`).toSorted();

  return createHash("md5").update(drafts.join(",")).digest("hex");
}

/** Closes the sitting with its score and verdicts, only if its drafts are still the ones graded. */
async function closeSitting({
  mock,
  now,
  paper: { conditions, graded, result },
  reads,
  tx,
}: {
  mock: MockSitting;
  now: Date;
  paper: GradedPaper;
  reads: HandInReads;
  tx: TransactionClient;
}): Promise<MockSitting | null> {
  const spendsUses = Boolean(mock.goalId) && conditions.purpose !== "placement";
  const verdicts = getMockVerdicts(graded);

  const closed = await tx.$queryRaw<{ id: string }[]>`
    WITH closed AS (
      UPDATE mock_exams
      SET status = 'handedIn',
        finished_at = ${now.toISOString()}::timestamp,
        conditions = ${JSON.stringify(conditions)}::jsonb,
        result = ${result ? JSON.stringify(result) : null}::jsonb,
        verdicts = coalesce(verdicts, '{}'::jsonb) || ${JSON.stringify(verdicts)}::jsonb,
        updated_at = ${now.toISOString()}::timestamp
      WHERE id = ${mock.id}::uuid
        AND status = 'active'
        AND section_index = ${mock.sectionIndex}
        AND (
          SELECT md5(coalesce(
            string_agg(item_id::text || ':' || coalesce(revision::text, ''), ',' ORDER BY item_id),
            ''
          ))
          FROM mock_exam_answers
          WHERE mock_exam_id = ${mock.id}::uuid
        ) = ${getDraftsFingerprint(mock)}
      RETURNING id
    ),
    spent AS (
      UPDATE mock_item_uses
      SET spent_at = ${now.toISOString()}::timestamp
      WHERE ${spendsUses}
        AND mock_exam_id IN (SELECT id FROM closed)
        AND (spent_at IS NULL OR spent_at > ${now.toISOString()}::timestamp)
    )
    SELECT id FROM closed
  `;

  if (closed.length === 0) {
    return null;
  }

  const relearnSkillIds = graded.questions.flatMap((question) =>
    question.grade.isCorrect || !reads.relearn.has(question.item.skillId)
      ? []
      : [question.item.skillId],
  );

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: {
          mockId: mock.id,
          ...(relearnSkillIds.length > 0 && { relearnSkillIds: [...new Set(relearnSkillIds)] }),
          timeZone: reads.timeZone,
        },
        kind: "settleMock",
      },
      ...listHandInEssayWork({ mock, timeZone: reads.timeZone }),
    ],
    userId: mock.userId,
  });

  return {
    ...mock,
    conditions,
    finishedAt: now,
    result,
    status: "handedIn",
    updatedAt: now,
    verdicts,
  };
}

/**
 * A repeated hand-in of a paper still settling starts its owed settlement again, in case the first
 * start was lost; a running one ignores the second start.
 */
export function wakeSettlement(mock: MockSitting | null): void {
  if (mock?.status === "handedIn") {
    after(() => startFollowUps(mock.userId));
  }
}

function toHandInStatus(mock: MockSitting | null, section: number): HandInStatus | null {
  if (mock?.status === "expired") {
    return "expired";
  }

  if (isHandedIn(mock)) {
    return "finished";
  }

  return mock?.status === "active" && mock.sectionIndex === section ? null : "notRunning";
}

/**
 * Closes the paper and keeps its score; a follow-up records what its answers change. The drafts are
 * graded before the learner lock, and the close counts only if no save landed since. The plan's
 * offer needs only that score, so it loads while the paper closes.
 */
export async function handInMock({
  mock,
  owned: { blueprint, goal },
  timeZone,
}: {
  mock: MockSitting;
  owned: Pick<OwnedMock, "blueprint" | "goal">;
  timeZone: string;
}): Promise<HandIn> {
  const reads = await readHandIn({ mock, timeZone });
  const paper = gradeSitting({ mock, now: new Date(), reads });

  // A read that fails here is read again by the view, so a failed close never waits on it.
  const offers = safeAsync(() =>
    loadMockPlanOffers({ blueprint, goal, purpose: mock.conditions.purpose, result: paper.result }),
  );

  const handIn = await writeLearnerChange<Omit<HandIn, "known"> & { retried?: boolean }>(
    { userId: mock.userId },
    async (tx) => {
      const now = new Date();

      if (hasTimeRunOutAway({ mock, now: now.getTime() })) {
        return unchanged({ closed: null, status: "expired" as const });
      }

      const isSameClock =
        withSectionTimeout({ mock, now }).timedOutSections.length ===
        paper.conditions.timedOutSections.length;

      const closed = await closeSitting({
        mock,
        now,
        paper: isSameClock ? paper : gradeSitting({ mock, now, reads }),
        reads,
        tx,
      });

      if (closed) {
        return { closed, status: "finished" };
      }

      // Another request handed it in, a section moved, or a save landed since the drafts were read.
      const current = await findMockSitting(tx, mock.id);
      const refused = toHandInStatus(current, mock.sectionIndex);

      if (refused || !current) {
        return unchanged({ closed: null, status: refused ?? ("notRunning" as const) });
      }

      const retried = await closeSitting({
        mock: current,
        now,
        paper: gradeSitting({ mock: current, now, reads }),
        reads,
        tx,
      });

      return retried
        ? { closed: retried, retried: true, status: "finished" }
        : unchanged({ closed: null, status: "notRunning" as const });
    },
  );

  revalidateCacheTags([getLearnerModelCacheTag(mock.userId)]);

  return {
    closed: handIn.closed,
    known: {
      items: reads.grading.items,
      offers: handIn.retried ? undefined : offers,
      planAreas: reads.planAreas,
    },
    status: handIn.status,
  };
}
