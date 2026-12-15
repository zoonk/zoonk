import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { adoptStudyZone } from "../../../learner/_utils/goal-time-zone";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { type MockConditions } from "../mock-contract";
import { completeMock, readHandIn } from "./complete-mock";
import {
  type MockSitting,
  type OwnedMock,
  findMockSitting,
  getSectionDeadline,
} from "./owned-mock";

/**
 * Far longer than a hand-in takes, so an older claim belongs to a request that died. If one still
 * runs, attempts are unique per mock and item: the second grader fails instead of grading twice.
 */
const HAND_IN_LEASE_MS = 300_000;

const CLAIM_POLL_MS = 250;

type ClaimedMock = MockSitting & { handInClaimedAt: Date };

export function withSectionTimeout({
  mock,
  now,
}: {
  mock: MockSitting;
  now: Date;
}): MockConditions {
  const { conditions, sectionIndex } = mock;

  const timedOut =
    sectionIndex < conditions.sections.length &&
    now.getTime() >= getSectionDeadline(mock).getTime();

  return timedOut
    ? { ...conditions, timedOutSections: [...conditions.timedOutSections, sectionIndex] }
    : conditions;
}

async function claimHandIn(
  current: MockSitting,
  timeZone: string,
): Promise<{ mock: ClaimedMock; timeZone: string } | null> {
  const handedIn = current.conditions.sections.length;

  if (current.sectionIndex >= handedIn) {
    const now = new Date();

    const { count } = await prisma.mockExam.updateMany({
      data: { handInClaimedAt: now },
      where: {
        OR: [
          { handInClaimedAt: null },
          { handInClaimedAt: { lt: new Date(now.getTime() - HAND_IN_LEASE_MS) } },
        ],
        id: current.id,
        status: "active",
      },
    });

    return count > 0 ? { mock: { ...current, handInClaimedAt: now }, timeZone } : null;
  }

  return writeLearnerChange({ userId: current.userId }, async (tx) => {
    const locked = await findMockSitting(tx, current.id);

    if (locked?.status !== "active" || locked.sectionIndex !== current.sectionIndex) {
      return unchanged(null);
    }

    const now = new Date();
    const conditions = withSectionTimeout({ mock: locked, now });

    const zone = locked.blockId
      ? timeZone
      : await adoptStudyZone(tx, { goalId: locked.goalId, now, timeZone, userId: locked.userId });

    await tx.mockExam.update({
      data: { conditions, handInClaimedAt: now, sectionIndex: handedIn },
      where: { id: locked.id },
    });

    return {
      mock: { ...locked, conditions, handInClaimedAt: now, sectionIndex: handedIn },
      timeZone: zone,
    };
  });
}

/**
 * One request grades a hand-in; duplicates wait for its result without holding a database
 * connection. A finish that fails after recording the answers keeps them; retrying skips them.
 * `mock` is the sitting as the caller just read it; a duplicate reads it again after waiting.
 */
export async function endMock({
  current = null,
  mock,
  owned,
  timeZone,
}: {
  current?: MockSitting | null;
  mock: MockSitting;
  owned: OwnedMock;
  timeZone: string;
}): Promise<"expired" | "finished" | "notRunning"> {
  const sitting = current ?? mock;

  if (sitting.status !== "active") {
    return sitting.status === "finished" || sitting.status === "expired"
      ? sitting.status
      : "notRunning";
  }

  if (
    sitting.sectionIndex < sitting.conditions.sections.length &&
    sitting.sectionIndex !== mock.sectionIndex
  ) {
    return "notRunning";
  }

  // Reads that a lost claim discards: a duplicate hand-in starts them again after waiting.
  const reads = readHandIn(sitting);
  const claimed = await claimHandIn(sitting, timeZone);

  if (!claimed) {
    // oxlint-disable-next-line zoonk/no-silent-catch -- The request holding the claim reads its own; a failure here changes nothing.
    await reads.catch(() => null);
    await wait(CLAIM_POLL_MS);
    const reread = await findMockSitting(prisma, mock.id);
    return reread ? endMock({ current: reread, mock, owned, timeZone }) : "notRunning";
  }

  const { error } = await safeAsync(() => completeMock({ ...claimed, owned, reads }));

  if (error) {
    await prisma.mockExam.updateMany({
      data: { handInClaimedAt: null },
      where: { handInClaimedAt: claimed.mock.handInClaimedAt, id: mock.id },
    });

    throw error;
  }

  return "finished";
}
