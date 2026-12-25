import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type LearnerScope, getLearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { findOwnSources } from "../sources/own-sources";

const MAX_RESEARCH_SOURCES = 5;

export type ResearchAccess =
  | { status: "unauthorized" }
  | { status: "notFound" }
  | { goalId: string; researchRunId: string | null; sourceIds: string[]; status: "ready" };

/** Only the learner's own uploads, so a pick from the Library can't steer a shared blueprint. */
async function findOwnUploadIds({
  sourceIds,
  ...learner
}: LearnerScope & { sourceIds: string[] }): Promise<string[] | null> {
  const uploads = await findOwnSources({
    ...learner,
    origin: "upload",
    sourceIds: [...new Set(sourceIds)].slice(0, MAX_RESEARCH_SOURCES),
  });

  return uploads.unresolved.length === 0 ? uploads.resolved : null;
}

export async function getResearchAccess({
  goalId,
  sourceIds = [],
}: {
  goalId: string;
  sourceIds?: string[];
}): Promise<ResearchAccess> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!isUuid(goalId)) {
    return { status: "notFound" };
  }

  const [goal, readableIds] = await Promise.all([
    db.query.goals.findFirst({
      columns: { id: true, researchRunId: true },
      where: { ...goalsOf(learner), id: goalId },
    }),
    findOwnUploadIds({ ...learner, sourceIds }),
  ]);

  if (!goal || !readableIds) {
    return { status: "notFound" };
  }

  return {
    goalId: goal.id,
    researchRunId: goal.researchRunId,
    sourceIds: readableIds,
    status: "ready",
  };
}
