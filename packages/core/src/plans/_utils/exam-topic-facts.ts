import { isJsonObject } from "@zoonk/utils/json";
import { getKnownSubjects } from "../../learner/placement/placement-contract";
import { type UntaughtAnswer, readExamKnowledge } from "../path/exam-knowledge";
import { type ExamTopicFacts } from "../path/exam-order";
import { getExamWorth } from "../path/exam-worth";
import { type PlanGraph } from "../path/plan-state";
import { listAskedOften } from "../path/topic-weights";
import { type loadPlannerExamFacts } from "./planner-inputs";

type Notice = Pick<
  Awaited<ReturnType<typeof loadPlannerExamFacts>>,
  "areasBySubject" | "scoredAreas" | "topicLevels" | "writtenAreas"
>;

/** What each of an exam's topics is worth, how it's asked, and what the learner knows of it already. */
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
  const startsFromZero = isJsonObject(details) && details.level === "none";

  return {
    askedOften: listAskedOften({ graph, levels: notice.topicLevels }),
    ...readExamKnowledge({
      answers,
      graph,
      knownAreas: new Set(known.flatMap((name) => notice.areasBySubject?.get(name) ?? [name])),
      saidWhichAreas: known.length > 0 || startsFromZero,
    }),
    worth: getExamWorth({ ...notice, graph, weighted }),
  };
}
