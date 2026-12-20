import "server-only";
import { type ProposeTeachingChange } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getSession } from "../../users/get-session";
import { findAnsweringQuestion } from "../_utils/answering-question";
import { findQuotedSentence } from "../_utils/quoted-sentence";
import { type TeachingChangeAnswerView } from "../teaching-change-contract";
import { claimFigures } from "./claim-figures";
import { toTeachingChangeView, toTutorFigureView } from "./teaching-change-view";

type Proposal =
  | { status: "proposed"; card: TeachingChangeAnswerView }
  | { status: "notPossible" | "notQuoted" };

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
      select: { teachingChange: { include: { figure: true } } },
      where: {
        generationRevision: revision,
        goalId,
        id: questionId,
        status: "running",
        thread: { userId },
      },
    });

    const step = await tx.step.findFirst({
      select: { kind: true },
      where: { ...CURRENT_STEPS, id: stepId },
    });

    if (!current || !step) {
      return unchanged({ status: "notPossible" as const });
    }

    const existing = current.teachingChange;
    const preview = step.kind === "explanation";

    if (!existing && preview) {
      await claimFigures({ batches: [{ stepIds: [stepId] }], form, tx, userId });
    }

    const saved =
      existing ??
      (await tx.teachingChange.create({
        data: {
          ...(preview && { figure: { connect: { stepId_form: { form, stepId } } } }),
          form,
          goal: { connect: { id: goalId } },
          question: { connect: { id: questionId } },
          text,
          user: { connect: { id: userId } },
        },
        include: { figure: true },
      }));

    const figure = toTutorFigureView(saved.figure);
    const card = { change: toTeachingChangeView({ change: saved, figure }), figure };
    const result = { card, status: "proposed" as const };
    return existing ? unchanged(result) : result;
  });
}
