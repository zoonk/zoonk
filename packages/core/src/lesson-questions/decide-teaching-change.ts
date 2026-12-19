import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { decidePathChange } from "../plans/decide-plan-change";
import { type PathChangeView } from "../plans/plan-path-view-contract";
import { changeSaying, writeSaying } from "../profile/sayings/_utils/saying-writes";
import { getSession } from "../users/get-session";
import { toTeachingChangeView, toTutorFigureView } from "./figures/teaching-change-view";
import {
  type TeachingChangeDecision,
  type TeachingChangeView,
  type TutorFigureView,
} from "./teaching-change-contract";

export type TeachingChangeAnswer =
  | {
      change: TeachingChangeView;
      figure: TutorFigureView | null;
      /** The plan change it applied with it, as it stands now; null without one. */
      planChange: PathChangeView | null;
      status: "updated";
    }
  | { status: "conflict" | "drawing" | "notFound" | "unauthorized" };

function findChange({ changeId, userId }: { changeId: string; userId: string }) {
  return prisma.teachingChange.findFirst({
    include: { question: { select: { figure: true, planChange: true } } },
    where: { id: changeId, userId },
  });
}

type FoundChange = NonNullable<Awaited<ReturnType<typeof findChange>>>;

/** Applies the question's plan change too, unless it moved on; a repriced one waits for another tap. */
async function applyPlanPart({
  decision,
  found,
}: {
  decision: TeachingChangeDecision;
  found: FoundChange;
}): Promise<{ applied: boolean; view: PathChangeView | null }> {
  const plan = found.question.planChange;

  if (plan?.status !== "proposed") {
    return { applied: true, view: null };
  }

  const answered = await decidePathChange({
    changeId: plan.id,
    decision: { quote: decision.quote, status: "applied", timeZone: decision.timeZone },
    goalId: found.goalId,
  });

  return answered.status === "updated"
    ? { applied: answered.change.status === "applied", view: answered.change }
    : { applied: false, view: null };
}

/** Keeps the learner's sentence as a saying for the goal, once, which owes the lens its compile. */
async function keepSentence({ found, userId }: { found: FoundChange; userId: string }) {
  await writeLearnerChange({ userId }, async (tx) => {
    const claimed = await tx.teachingChange.updateMany({
      data: { decidedAt: new Date(), status: "applied" },
      where: { id: found.id, status: { in: ["proposed", "undone"] } },
    });

    if (claimed.count === 0) {
      return unchanged(null);
    }

    const saying = await writeSaying(tx, {
      goalId: found.goalId,
      source: "buddy",
      sourceRef: found.questionId,
      text: found.text,
      userId,
    });

    await tx.teachingChange.update({ data: { sayingId: saying.id }, where: { id: found.id } });
    return null;
  });
}

async function takeBackSentence(tx: TransactionClient, found: FoundChange) {
  const { count } = await tx.teachingChange.updateMany({
    data: { decidedAt: new Date(), status: "undone" },
    where: { id: found.id, status: "applied" },
  });

  if (count === 0) {
    return false;
  }

  const current = await tx.teachingChange.findUnique({
    select: { sayingId: true },
    where: { id: found.id },
  });

  if (current?.sayingId) {
    await changeSaying(tx, { id: current.sayingId, text: null, userId: found.userId });
  }

  return true;
}

async function undoTeachingChange({
  decision,
  found,
}: {
  decision: TeachingChangeDecision;
  found: FoundChange;
}): Promise<PathChangeView | "conflict" | null> {
  const plan = found.question.planChange;

  if (plan?.status !== "applied") {
    await writeLearnerChange(
      { userId: found.userId },
      async (tx) => (await takeBackSentence(tx, found)) || unchanged(false),
    );

    return null;
  }

  const undone = await decidePathChange({
    changeId: plan.id,
    decision: { status: "undone", timeZone: decision.timeZone },
    goalId: found.goalId,
    undoTogether: (tx) => takeBackSentence(tx, found),
  });

  return undone.status === "updated" ? undone.change : "conflict";
}

/**
 * The learner's answer to a teaching change the buddy proposed: Apply keeps their sentence and
 * applies the question's plan change with it, Undo takes both back, and Apply after Undo applies
 * them again. Answering twice changes nothing more.
 */
export async function decideTeachingChange({
  changeId,
  decision,
}: {
  changeId: string;
  decision: TeachingChangeDecision;
}): Promise<TeachingChangeAnswer> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (!isUuid(changeId)) {
    return { status: "notFound" };
  }

  const found = await findChange({ changeId, userId });

  if (!found) {
    return { status: "notFound" };
  }

  const figureBefore = toTutorFigureView(found.question.figure);
  let planChange: PathChangeView | null = null;

  if (decision.status === "applied" && found.status !== "applied") {
    if (figureBefore?.status === "drawing") {
      return { status: "drawing" };
    }

    const plan = await applyPlanPart({ decision, found });
    planChange = plan.view;

    if (plan.applied) {
      await keepSentence({ found, userId });
    }
  }

  if (decision.status === "undone" && found.status === "applied") {
    const undone = await undoTeachingChange({ decision, found });

    if (undone === "conflict") {
      return { status: "conflict" };
    }

    planChange = undone;
  }

  revalidateCacheTags([getLearningProfileCacheTag(userId)]);

  const now = await findChange({ changeId, userId });

  if (!now) {
    return { status: "notFound" };
  }

  const figure = toTutorFigureView(now.question.figure);

  return {
    change: toTeachingChangeView({
      change: now,
      figure,
      hasPlanChange: now.question.planChange !== null,
    }),
    figure,
    planChange,
    status: "updated",
  };
}
