import "server-only";
import { type ProposeTeachingChange } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getSession } from "../../users/get-session";
import { findAnsweringQuestion } from "../_utils/answering-question";
import { findQuotedSentence } from "../_utils/quoted-sentence";
import { type TeachingChangeAnswerView } from "../teaching-change-contract";
import { toTeachingChangeView, toTutorFigureView } from "./teaching-change-view";

type Proposal =
  | { status: "proposed"; card: TeachingChangeAnswerView }
  | { status: "notPossible" | "notQuoted" | "alreadySaid" };

export async function proposeTeachingChange({
  questionId,
  revision,
  teaching,
}: {
  questionId: string;
  revision: number;
  teaching: Parameters<ProposeTeachingChange>[0];
}): Promise<Proposal> {
  const session = await getSession();
  const userId = session?.user.id;
  const answering = userId ? await findAnsweringQuestion({ questionId, revision, userId }) : null;
  const stepId = answering?.question.libraryStepId;

  if (!answering || !userId || !stepId) {
    return { status: "notPossible" };
  }

  const goalId = answering.goal.id;

  const text = findQuotedSentence({
    message: answering.question.question,
    sentence: teaching.sentence,
  });

  if (!text) {
    return { status: "notQuoted" };
  }

  const { form } = teaching;

  return writeLearnerChange<Proposal>({ userId }, async (tx) => {
    const current = await tx.lessonQuestion.findFirst({
      select: { figure: true, teachingChange: true },
      where: {
        generationRevision: revision,
        goalId,
        id: questionId,
        status: "running",
        thread: { userId },
      },
    });

    const step = await tx.step.findFirst({
      select: { id: true },
      where: { ...CURRENT_STEPS, id: stepId, kind: "explanation" },
    });

    if (!current || !step) {
      return unchanged({ status: "notPossible" as const });
    }

    const existing = toTutorFigureView(current.figure);

    if (existing && current.teachingChange) {
      const change = toTeachingChangeView({ change: current.teachingChange, figure: existing });
      return unchanged({ card: { change, figure: existing }, status: "proposed" as const });
    }

    const said = await tx.learnerSaying.findFirst({
      where: {
        OR: [{ goalId: null }, { goalId }],
        removedAt: null,
        text: { equals: text, mode: "insensitive" },
        userId,
      },
    });

    if (said) {
      return unchanged({ status: "alreadySaid" as const });
    }

    const saved = await tx.teachingChange.create({ data: { goalId, questionId, text, userId } });
    const row = await tx.tutorFigure.create({ data: { form, questionId, stepId, userId } });
    const figure = toTutorFigureView(row);

    if (!figure) {
      throw new Error("Missing drawing");
    }

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { figureId: row.id }, kind: "drawTutorFigure" }],
      userId,
    });

    return {
      card: { change: toTeachingChangeView({ change: saved, figure }), figure },
      status: "proposed" as const,
    };
  });
}
