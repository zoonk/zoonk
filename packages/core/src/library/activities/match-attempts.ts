import { matchCredit } from "../../player/contracts/match-credit";
import { type ActivityAnswer } from "./activity-answer-schema";
import { type ActivityStepContent } from "./activity-templates";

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
