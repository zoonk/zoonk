import { getKnownSubjects } from "../../learner/placement/placement-contract";
import { type UntaughtAnswer, readExamKnowledge } from "../path/exam-knowledge";
import { type ExamTopicFacts } from "../path/exam-order";
import { getExamWorth } from "../path/exam-worth";
import { type PlanGraph } from "../path/plan-state";
import { type loadPlannerExamFacts } from "./planner-inputs";

type Notice = Pick<
  Awaited<ReturnType<typeof loadPlannerExamFacts>>,
  "areasBySubject" | "scoredAreas" | "topicLevels"
>;

/** What each of an exam's topics is worth, and how much of it the learner knows already. */
export function readExamTopicFacts({
  answers,
  details,
  graph,
  notice,
  weighted,
}: {
  answers: readonly UntaughtAnswer[];
  /** The goal's own, which hold the subjects the learner said they know. */
  details: unknown;
  graph: PlanGraph;
  notice: Notice;
  weighted: PlanGraph;
}): ExamTopicFacts {
  const known = getKnownSubjects({ details });

  return {
    ...readExamKnowledge({
      answers,
      graph,
      knownAreas: new Set(known.flatMap((name) => notice.areasBySubject?.get(name) ?? [name])),
    }),
    worth: getExamWorth({ ...notice, graph, weighted }),
  };
}
