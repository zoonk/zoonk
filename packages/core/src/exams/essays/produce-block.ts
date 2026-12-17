import { type StudySessionBlock } from "@zoonk/db";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { type WritingPacing } from "./writing-contract";

export type PlannedProduce = {
  minutes: number;
  pacing?: WritingPacing["source"];
  placement?: boolean;
  taskKey: string;
  title: string;
};

type ProduceBlock = Pick<StudySessionBlock, "canDo" | "kind" | "lessonId"> & {
  estimatedMinutes: number;
  payload: BlockPayload;
};

export function toProduceBlock(produce: PlannedProduce): ProduceBlock {
  return {
    canDo: null,
    estimatedMinutes: produce.minutes,
    kind: "produce",
    lessonId: null,
    payload: toBlockPayload({
      skillIds: [],
      title: produce.title,
      writing: { admissionId: null, draft: null, taskKey: produce.taskKey, unit: "answer" },
      writingPacing: produce.pacing ?? "practice",
      writingPlacement: produce.placement,
    }),
  };
}
