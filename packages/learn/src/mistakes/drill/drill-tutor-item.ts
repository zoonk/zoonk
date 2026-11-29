import { type TutorItem } from "../../questions/question-tutor";
import { type Drill } from "./drill-types";

export function getIdeaTutorItem({
  drill,
  position,
}: {
  drill: Drill;
  position: number;
}): TutorItem | null {
  const lesson = drill.kind === "reteach" ? drill.lesson : null;

  if (!lesson) {
    return null;
  }

  return {
    answered: false,
    blockId: null,
    itemId: lesson.id,
    lesson: { id: lesson.id, step: null },
    missed: false,
    position,
    text: lesson.title,
  };
}
