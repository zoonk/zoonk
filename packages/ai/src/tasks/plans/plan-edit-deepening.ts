import { matchNamedAreas } from "./plan-edit-areas";

export const DEEPENING_SCOPES = ["lesson", "step"] as const;

export type DeepeningScope = (typeof DEEPENING_SCOPES)[number];

const MAX_DEEPENING_LESSONS = 9;

export type DeepeningLesson = {
  area: string;
  finished: boolean;
  skill: string;
  stepTopic: string | null;
  title: string;
};

export type OpenDeepeningProposal = {
  area: string;
  objective: string;
  payFrom?: string[];
  status: "proposed" | "declined";
};

export type DeepenOperation = {
  clearDonorRestriction?: true;
  kind: "deepenTopic";
  lessons?: number;
  objective: string | null;
  payFrom?: string[];
  revise: boolean;
};

export function toDeepenOperation({
  change,
  context,
}: {
  change: {
    areas: string[] | null;
    lessons?: number | null;
    revise: boolean;
    scope?: DeepeningScope | null;
    topics: readonly { name: string }[] | null;
  };
  context: {
    areas: readonly string[];
    lesson?: DeepeningLesson;
    openProposal?: OpenDeepeningProposal;
    request?: string;
  };
}): DeepenOperation | null {
  const { revise } = change;
  const target = revise ? context.openProposal : context.lesson;

  if (!target) {
    return null;
  }

  const payFrom = matchNamedAreas({ ...context, exclude: target.area, values: change.areas });
  const lessons = Math.min(change.lessons ?? 0, MAX_DEEPENING_LESSONS);
  const named = change.topics?.[0]?.name.trim();
  const step = change.scope === "step" && !revise ? context.lesson?.stepTopic : null;

  return {
    ...(revise &&
      change.areas?.length === 0 &&
      context.openProposal?.payFrom?.length && { clearDonorRestriction: true as const }),
    kind: "deepenTopic",
    ...(lessons > 0 && { lessons }),
    objective: named || step || null,
    ...(payFrom.length > 0 && { payFrom }),
    revise,
  };
}
