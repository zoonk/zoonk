import {
  type Goal,
  type Plan,
  type PlanItem,
  type StudySession,
  type StudySessionBlock,
  and,
  jsonAt,
  prisma,
  related,
} from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import "server-only";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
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
  /** The instant `today` was read at. */
  now: Date;
  plan: Plan;
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
  userId: string;
};

export type OwnedChallengeResult =
  | { challenge: OwnedChallenge; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Requires a session; another learner's item and non-challenge items both return notFound. */
export async function findOwnedChallenge({
  planItemId,
  timeZone: requestTimeZone,
}: {
  planItemId: string;
  timeZone?: string;
}): Promise<OwnedChallengeResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const organizationId = session.site?.organizationId;

  const item = isUuid(planItemId)
    ? await prisma.orm.public.PlanItem.where({ id: planItemId })
        .where((row) =>
          and(
            row.kind.in(CHALLENGE_KINDS),
            row.plan.some((plan) => plan.goal.some({ userId })),
          ),
        )
        .with(
          (query) =>
            organizationId !== undefined &&
            query.where((row) => row.plan.some((plan) => plan.goal.some({ organizationId }))),
        )
        .include("plan", (plans) =>
          plans
            .include("goal", (goals) => goals.include("examBlueprint"))
            .include("items", (items) => items.orderBy((row) => row.position.asc())),
        )
        .first()
    : null;

  if (!item) {
    return { status: "notFound" };
  }

  const { plan, ...planItem } = item;
  const { goal: planGoal, items, ...planRow } = related(plan);
  const goal = related(planGoal);
  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });

  const examBlueprint = goal.examBlueprint
    ? await toLearnerBlueprint({ blueprint: goal.examBlueprint, language: goal.language })
    : null;

  const now = new Date();

  return {
    challenge: {
      goal: { ...goal, examBlueprint },
      item: planItem,
      items,
      now,
      plan: planRow,
      timeZone,
      today: getDateInTimeZone({ date: now, timeZone }),
      userId,
    },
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
  return (
    prisma.orm.public.StudySessionBlock.where((row, tools) =>
      and(
        row.kind.eq("checkpoint"),
        jsonAt(tools, row.payload, ["planItemId"]).eq(challenge.item.id),
        row.session.some((sessionRow) =>
          and(sessionRow.goalId.eq(challenge.goal.id), sessionRow.userId.eq(challenge.userId)),
        ),
        row.status.in(["active", "completed"]),
      ),
    )
      // Two blocks made in the same instant are told apart by their ids, which follow time too.
      .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
      .include("session")
      .first()
  );
}
