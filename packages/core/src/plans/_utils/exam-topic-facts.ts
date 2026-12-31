import { isJsonObject } from "@zoonk/utils/json";
import { getKnownSubjects } from "../../learner/placement/placement-contract";
import { type SkillMistakeSignal } from "../../learner/skill-mistake-signal";
import { readExamKnowledge } from "../path/exam-knowledge";
import { type ExamTopicFacts } from "../path/exam-order";
import { getExamWorth } from "../path/exam-worth";
import { type PlanGraph } from "../path/plan-state";
import { listAskedOften } from "../path/topic-weights";
import { type loadPlannerExamFacts } from "./planner-inputs";
import { type TopicEvidence } from "./untaught-answers";

type Notice = Pick<
  Awaited<ReturnType<typeof loadPlannerExamFacts>>,
  "areasBySubject" | "scoredAreas" | "topicLevels" | "writtenAreas"
>;

export function readExamTopicFacts({
  details,
  evidence,
  graph,
  notice,
  signals,
  weighted,
}: {
  details: unknown;
  evidence: TopicEvidence;
  graph: PlanGraph;
  notice: Notice;
  signals: ReadonlyMap<string, SkillMistakeSignal>;
  weighted: PlanGraph;
}): ExamTopicFacts {
  const known = getKnownSubjects({ details });
  const startsFromZero = isJsonObject(details) && details.level === "none";

  return {
    askedOften: listAskedOften({ graph, levels: notice.topicLevels }),
    ...readExamKnowledge({
      ...evidence,
      graph,
      knownAreas: new Set(known.flatMap((name) => notice.areasBySubject?.get(name) ?? [name])),
      saidWhichAreas: known.length > 0 || startsFromZero,
    }),
    stuck: new Set([...signals].flatMap(([skillId, { stuck }]) => (stuck ? [skillId] : []))),
    worth: getExamWorth({ ...notice, graph, weighted }),
  };
}
