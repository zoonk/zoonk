import { found, listOf } from "@zoonk/db";
import "server-only";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getPracticeAnswerScope } from "./_utils/practice-answer-scope";
import { practiceScopeKey, roundPlace, roundSteps } from "./_utils/practice-round";
import { startPracticeRound } from "./_utils/start-practice-round";
import { type MistakePlaceInput } from "./contract";

export async function updateMistakePracticePlace(input: MistakePlaceInput) {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" as const };
  }

  const { userId } = learner;
  const { draft, mistakeId, roundId } = input;

  if (draft) {
    const scope = await getPracticeAnswerScope({ ...input, learner });

    if (
      !scope ||
      draft.answer?.kind === "revealed" ||
      !(await startPracticeRound({ mistakeId, run: input, timeZone: scope.timeZone, userId }))
    ) {
      return { status: "notFound" as const };
    }
  }

  return writeLearnerChange<{ status: "ready" | "notFound" }>({ userId }, async (tx) => {
    const where = { id: roundId, userId };
    const round = await tx.orm.public.MistakePracticeRound.where(where).first();

    if (
      !round ||
      round.endedAt ||
      round.scope !== practiceScopeKey(input) ||
      !listOf(round.mistakeIds).includes(mistakeId)
    ) {
      return unchanged({ status: "notFound" });
    }

    const latest = roundPlace(round);
    const steps = roundSteps(round);

    if (draft) {
      if (
        steps.some((saved) => saved.mistakeId === mistakeId) ||
        (latest &&
          "draft" in latest &&
          (latest.mistakeId !== mistakeId || latest.draft.revision >= draft.revision))
      ) {
        return unchanged({ status: "ready" });
      }

      await found(
        tx.orm.public.MistakePracticeRound.where(where).updateAll({
          steps: [...steps, { draft, mistakeId }],
        }),
      );
    } else {
      if (latest?.mistakeId !== mistakeId || !("debrief" in latest) || !latest.debrief) {
        return unchanged({ status: "ready" });
      }

      await found(
        tx.orm.public.MistakePracticeRound.where(where).updateAll({
          steps: [...steps.slice(0, -1), { answerId: latest.answerId, mistakeId }],
        }),
      );
    }

    return { status: "ready" };
  });
}
