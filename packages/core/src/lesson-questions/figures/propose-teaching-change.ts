import { type ProposeTeachingChange } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import "server-only";
import { and, found } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { findAnsweringQuestion } from "../_utils/answering-question";
import { findQuotedSentence } from "../_utils/quoted-sentence";
import { type TeachingChangeAnswerView } from "../teaching-change-contract";
import { applyTeachingChange } from "./apply-teaching-change";
import { claimFigures } from "./claim-figures";
import { toTeachingChangeView, toTutorFigureView } from "./teaching-change-view";

type Proposal =
  | { status: "applied" | "proposed"; card: TeachingChangeAnswerView }
  | { status: "notPossible" | "notQuoted" | "full" | "limit" };

export async function proposeTeachingChange({
  questionId,
  revision,
  teaching,
}: {
  questionId: string;
  revision: number;
  teaching: Parameters<ProposeTeachingChange>[0];
}): Promise<Proposal> {
  const learner = await getLearnerScope();

  const answering = learner ? await findAnsweringQuestion({ learner, questionId, revision }) : null;

  const stepId = answering?.question.libraryStepId;

  if (!answering || !learner || !stepId) {
    return { status: "notPossible" };
  }

  const { userId } = learner;
  const goalId = answering.goal.id;

  const text = findQuotedSentence({
    message: answering.question.question,
    sentence: teaching.sentence,
  });

  if (!text) {
    return { status: "notQuoted" };
  }

  const { form } = teaching;

  const result = await writeLearnerChange<Proposal>({ userId }, async (tx) => {
    const current = await tx.orm.public.LessonQuestion.where((row) =>
      and(
        row.generationRevision.eq(revision),
        row.goalId.eq(goalId),
        row.id.eq(questionId),
        row.status.eq("running"),
        row.thread.some((thread) => thread.userId.eq(userId)),
      ),
    )
      .select("id")
      .include("teachingChange", (teachingChange) => teachingChange.include("figure"))
      .first();

    const step = await tx.orm.public.Step.where({ ...CURRENT_STEPS, id: stepId })
      .select("kind")
      .first();

    if (!current || !step) {
      return unchanged({ status: "notPossible" as const });
    }

    const existing = current.teachingChange;

    if (existing) {
      if (existing.status === "undone") {
        return unchanged({ status: "notPossible" as const });
      }

      const figure = toTutorFigureView(existing.figure);

      return unchanged({
        card: { change: toTeachingChangeView({ change: existing, figure }), figure },
        status: existing.status,
      });
    }

    const previewStepId = step.kind === "explanation" ? stepId : undefined;

    const change = await tx.orm.public.TeachingChange.create({
      form,
      goalId,
      questionId,
      text,
      userId,
    });

    if (teaching.scope === "standing") {
      const status = await applyTeachingChange({ change, previewStepId, stepId, tx });

      if (status !== "applied") {
        return unchanged({ status });
      }
    } else if (previewStepId) {
      await claimFigures({ batches: [{ stepIds: [previewStepId] }], form, tx, userId });
    }

    const drawn = previewStepId
      ? await tx.orm.public.TutorFigure.where({ form, stepId: previewStepId }).firstOrThrow()
      : null;

    if (drawn) {
      await found(
        tx.orm.public.TeachingChange.where({ id: change.id }).updateAll({ figureId: drawn.id }),
      );
    }

    const status = teaching.scope === "standing" ? "applied" : "proposed";
    const figure = toTutorFigureView(drawn);

    const card = {
      change: toTeachingChangeView({ change: { ...change, status }, figure }),
      figure,
    };

    return { card, status };
  });

  if (result.status === "applied") {
    revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  }

  return result;
}
