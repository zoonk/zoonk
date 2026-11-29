import { getIdeaTutorItem } from "../../mistakes/drill/drill-tutor-item";
import { type TutorItem } from "../../questions/question-tutor";
import { type StudyBlockDetail, type StudyQuestion } from "../session-types";
import { type useBlockDrill } from "./block-question";
import { type QuestionBlockPhase } from "./question-block-state";

export function getBlockTutorItem({
  blockDrill,
  detail,
  index,
  phase,
  question,
}: {
  blockDrill: Pick<ReturnType<typeof useBlockDrill>, "drill" | "stage">;
  detail: StudyBlockDetail;
  index: number;
  phase: QuestionBlockPhase;
  question: StudyQuestion | null;
}): TutorItem | null {
  const answered = phase.kind === "feedback";
  const timed = blockDrill.drill !== null && blockDrill.drill.timeLimitSeconds !== null;

  if (blockDrill.stage === "idea" && blockDrill.drill) {
    return getIdeaTutorItem({ drill: blockDrill.drill, position: index });
  }

  if (!question || question.placement || (timed && !answered)) {
    return null;
  }

  return {
    answered,
    blockId: detail.block.id,
    itemId: question.itemId,
    missed: phase.kind === "feedback" && !phase.feedback.isCorrect,
    position: index,
    text: question.question,
  };
}
