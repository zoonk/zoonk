import "server-only";
import {
  type GoalTutorChangeRequest,
  type GoalTutorChangeResult,
  type GoalTutorDrawRequest,
  type GoalTutorDrawResult,
  type GoalTutorTeachingResult,
  type UnmetRequestKind,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import {
  countUnmetRequest,
  drawAnswerFigure,
  proposeTeachingChange,
} from "../figures/propose-teaching-change";
import { proposeTutorPlanChange } from "../propose-tutor-plan-change";
import { type TeachingChangeView, type TutorFigureView } from "../teaching-change-contract";
import { toPlanChangeModelResult } from "./tutor-plan-change-result";

/**
 * The buddy's tools that change the plan and how lessons teach, and that draw, for one claimed
 * answer. What they propose collects here, for the stream to send as each tool returns.
 */
export function createChangeTools({
  questionId,
  revision,
}: {
  questionId: string;
  revision: number;
}) {
  const figures: TutorFigureView[] = [];
  const proposals: { change: PlanChangeView; replaced: string[] }[] = [];
  const teachingChanges: TeachingChangeView[] = [];
  const unmet: UnmetRequestKind[] = [];

  const countUnmet = async (kind: UnmetRequestKind): Promise<void> => {
    unmet.push(kind);
    const { error } = await safeAsync(() => countUnmetRequest(kind));

    if (error) {
      logWarning("[Goal Tutor Unmet Request Error]", { error, kind });
    }
  };

  const proposePlan = async (requests: GoalTutorChangeRequest["changes"]) => {
    const { data, error } = await safeAsync(() =>
      proposeTutorPlanChange({ questionId, requests, revision }),
    );

    if (error) {
      logWarning("[Goal Tutor Plan Change Error]", { error, questionId });
      return { reason: "error", status: "notPossible" } as const;
    }

    if (data.status === "proposed") {
      proposals.push({ change: data.change, replaced: data.replaced });
    }

    return toPlanChangeModelResult(data);
  };

  const proposeTeaching = async (
    teaching: NonNullable<GoalTutorChangeRequest["teaching"]>,
  ): Promise<GoalTutorTeachingResult> => {
    const { data, error } = await safeAsync(() =>
      proposeTeachingChange({ questionId, revision, teaching }),
    );

    if (error) {
      logWarning("[Goal Tutor Teaching Change Error]", { error, questionId });
      return { status: "notPossible" };
    }

    if (data.change) {
      teachingChanges.push(data.change);
    }

    if (data.figure) {
      figures.push(data.figure);
    }

    return data.result;
  };

  const draw = async ({ form, what }: GoalTutorDrawRequest): Promise<GoalTutorDrawResult> => {
    const { data, error } = await safeAsync(() =>
      drawAnswerFigure({ form, questionId, revision, what }),
    );

    if (error) {
      logWarning("[Goal Tutor Draw Error]", { error, questionId });
      return { reason: "error", status: "unavailable" };
    }

    if (data.figure) {
      figures.push(data.figure);
    }

    return data.result;
  };

  // The plan part first: the teaching card reads whether the question proposed one.
  const proposeChange = async ({
    changes,
    teaching,
  }: GoalTutorChangeRequest): Promise<GoalTutorChangeResult> => {
    const plan = changes.length > 0 ? await proposePlan(changes) : null;
    return { plan, teaching: teaching ? await proposeTeaching(teaching) : null };
  };

  return { countUnmet, draw, figures, proposals, proposeChange, teachingChanges, unmet };
}
