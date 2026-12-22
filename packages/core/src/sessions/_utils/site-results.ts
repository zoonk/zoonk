import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";
import { NOTHING_REACHED } from "../reached";

/** Earned across everything someone learns, so it says how much they study outside the company. */
const ACCOUNT_BEATS: ReadonlySet<StoryBeat["kind"]> = new Set([
  "certificate",
  "energy",
  "level",
  "milestone",
  "week",
]);

type AccountResults = {
  ceremony?: unknown;
  certificates?: unknown[];
  milestones?: unknown[];
  reached?: typeof NOTHING_REACHED;
  story?: CompletionStory;
  week?: unknown;
};

/**
 * What finishing something answers on a company's site: its own result, without the levels, awards
 * and studied days of the whole account. Zoonk.com celebrates those the next time they're there.
 */
export function toSiteResult<Result extends AccountResults>(
  { organizationId }: Pick<LearnerScope, "organizationId">,
  result: Result,
): Result {
  if (!organizationId) {
    return result;
  }

  return {
    ...result,
    ...("ceremony" in result && { ceremony: null }),
    ...("certificates" in result && { certificates: [] }),
    ...("milestones" in result && { milestones: [] }),
    ...("reached" in result && { reached: NOTHING_REACHED }),
    ...("week" in result && { week: null }),
    ...(result.story && {
      story: {
        ...result.story,
        beats: result.story.beats.filter((beat) => !ACCOUNT_BEATS.has(beat.kind)),
      },
    }),
  };
}
