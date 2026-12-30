import {
  type Goal,
  type PlanItem,
  type StudySession,
  type StudySessionBlock,
  db,
  desc,
  jsonAt,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import "server-only";
import {
  type LearnerExamBlueprint,
  toLearnerBlueprint,
} from "../../library/exams/words/learner-exam";
import { readStageIds } from "../../plans/path/saved-stage-ids";
import { getLearnerSession } from "../../users/get-session";

const CHALLENGE_KINDS: PlanItem["kind"][] = ["boss", "checkpoint"];

type ChallengeItem = Omit<PlanItem, "stage">;

export type OwnedChallenge = {
  goal: Goal & { examBlueprint: LearnerExamBlueprint | null };
  item: ChallengeItem;
  /** Requires plan order. */
  items: ChallengeItem[];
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
  const organizationId = session.site?.organizationId;

  const saved = isUuid(planItemId)
    ? await db.query.planItems.findFirst({
        where: {
          id: planItemId,
          kind: { in: [...CHALLENGE_KINDS] },
          plan: { goal: { ...(organizationId && { organizationId }), userId } },
        },
        with: {
          plan: {
            with: {
              goal: { with: { examBlueprint: true } },
              items: { orderBy: { position: "asc" } },
            },
          },
        },
      })
    : null;

  const items = saved ? readStageIds(saved.plan) : [];
  const item = items.find(({ id }) => id === planItemId);

  if (!saved || !item) {
    return { status: "notFound" };
  }

  const { goal } = saved.plan;

  const examBlueprint = goal.examBlueprint
    ? await toLearnerBlueprint({ blueprint: goal.examBlueprint, language: goal.language })
    : null;

  return {
    challenge: { goal: { ...goal, examBlueprint }, item, items, now: new Date(), userId },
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
  return db.query.studySessionBlocks
    .findFirst({
      // Two blocks made in the same instant are told apart by their ids, which follow time too.
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        RAW: (row) => jsonAt(row.payload, ["planItemId"]).eq(challenge.item.id),
        kind: "checkpoint",
        session: { goalId: challenge.goal.id, userId: challenge.userId },
        status: { in: ["active", "completed"] },
      },
      with: { session: true },
    })
    .then((row) => row ?? null);
}
