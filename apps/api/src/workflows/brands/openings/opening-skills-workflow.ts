import { runUnderHold } from "@zoonk/ai/provenance/hold";
import {
  type OwedMatch,
  countFailedMatch,
  holdOpeningMatch,
  matchOpeningLines,
} from "@zoonk/core/brands/openings/match-lines";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { startOnce } from "../../_shared/run-token";
import { settleHoldStep } from "../steps/hold-steps";

async function holdOpeningMatchStep(input: Parameters<typeof holdOpeningMatch>[0]) {
  "use step";
  return holdOpeningMatch(input);
}

async function matchOpeningLinesStep({ holdId, ...match }: OwedMatch & { holdId: string | null }) {
  "use step";

  return collectCourseContentTags(() =>
    holdId ? runUnderHold(holdId, () => matchOpeningLines(match)) : matchOpeningLines(match),
  );
}

async function countFailedMatchStep(match: OwedMatch) {
  "use step";
  return countFailedMatch(match);
}

async function openingSkillsWorkflow(match: OwedMatch): Promise<void> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  const holdId = await holdOpeningMatchStep({ ...match, runId });

  try {
    await deliverCourseContent(matchOpeningLinesStep({ ...match, holdId }));
  } catch (error) {
    await countFailedMatchStep(match);
    throw error;
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

/** Nobody waits for it: whoever started the job's lessons is already in the first one. */
export function startOpeningSkills({ language, openingId }: OwedMatch): Promise<string> {
  return startOnce(
    openingSkillsWorkflow,
    [{ language, openingId }],
    `opening-skills:${openingId}:${language}`,
  );
}
