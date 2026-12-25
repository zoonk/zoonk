import {
  type Goal,
  type PlanItem,
  type StudySession,
  type StudySessionBlock,
  prisma,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import "server-only";
import {
  type LearnerExamBlueprint,
  toLearnerBlueprint,
} from "../../library/exams/words/learner-exam";
import { getLearnerSession } from "../../users/get-session";

const CHALLENGE_KINDS: PlanItem["kind"][] = ["boss", "checkpoint"];

export type OwnedChallenge = {
  goal: Goal & { examBlueprint: LearnerExamBlueprint | null };
  item: PlanItem;
  /** Requires plan order. */
  items: PlanItem[];
  now: Date;
  userId: string;
};

export type OwnedChallengeResult =
  | { challenge: OwnedChallenge; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Requires a session; another learner's item and non-challenge items both return notFound. */
export async function findOwnedChallenge({
  planItemId,
}: {
  planItemId: string;
}): Promise<OwnedChallengeResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const item = isUuid(planItemId)
    ? await prisma.planItem.findFirst({
        include: {
          plan: {
            include: {
              goal: { include: { examBlueprint: true } },
              items: { orderBy: { position: "asc" } },
            },
          },
        },
        where: {
          id: planItemId,
          kind: { in: CHALLENGE_KINDS },
          plan: { goal: { organizationId: session.site?.organizationId, userId } },
        },
      })
    : null;

  if (!item) {
    return { status: "notFound" };
  }

  const { plan, ...planItem } = item;
  const { goal, items } = plan;

  const examBlueprint = goal.examBlueprint
    ? await toLearnerBlueprint({ blueprint: goal.examBlueprint, language: goal.language })
    : null;

  return {
    challenge: { goal: { ...goal, examBlueprint }, item: planItem, items, now: new Date(), userId },
    status: "ready",
  };
}

export function isChallengeCall({ item }: Pick<OwnedChallenge, "item">): boolean {
  return item.kind === "checkpoint";
}

export type ChallengeBlock = StudySessionBlock & { session: StudySession };

/** Returns the latest block, which may belong to an earlier day's session. */
export function findChallengeBlock({
  challenge,
}: {
  challenge: Pick<OwnedChallenge, "goal" | "item" | "userId">;
}): Promise<ChallengeBlock | null> {
  return prisma.studySessionBlock.findFirst({
    include: { session: true },
    // Two blocks made in the same instant are told apart by their ids, which follow time too.
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: {
      kind: "checkpoint",
      payload: { equals: challenge.item.id, path: ["planItemId"] },
      session: { goalId: challenge.goal.id, userId: challenge.userId },
      status: { in: ["active", "completed"] },
    },
  });
}
