import { matchCredit } from "../../player/contracts/match-credit";
import { type ActivityAnswer } from "./activity-answer-schema";
import { type ActivityStepContent } from "./activity-templates";

type Links = Extract<ActivityAnswer, { kind: "links" }>;

export function matchActivityCredit(content: ActivityStepContent, answer: ActivityAnswer) {
  if (content.template !== "matchPairs" || answer.kind !== "links") {
    return null;
  }

  const ids = new Set(content.fields.pairs.map((pair) => pair.id));
  const [miss, ...solution] = answer.links;

  if (!miss || miss.from === miss.to || !ids.has(miss.from) || !ids.has(miss.to)) {
    return null;
  }

  const total = ids.size;

  const complete =
    solution.every(({ from, to }) => from === to && ids.delete(from)) && ids.size === 0;

  return matchCredit({ complete, mistakes: answer.links.length - total, total });
}

/** Older players draw a finished match activity from each left card's first try. */
export function firstAssignments({
  links,
}: Links): Extract<ActivityAnswer, { kind: "assignment" }> {
  return {
    kind: "assignment",
    pairs: Object.fromEntries(links.toReversed().map(({ from, to }) => [from, to])),
  };
}
