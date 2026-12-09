import "server-only";
import { listPracticeWritingTasks } from "../../exams/essays/_utils/practice-writing-tasks";
import { indexWritingTasks } from "../../exams/essays/_utils/writing-task-positions";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";

export function listBlueprintWritingTasks(blueprint?: LearnerExamBlueprint | null) {
  return blueprint
    ? listPracticeWritingTasks({
        classTest: Boolean(blueprint.ownerId),
        structure: readLearnerExamContent(blueprint).structure,
      })
    : [];
}

export function getBlueprintWritingTasks(blueprint?: LearnerExamBlueprint | null) {
  return indexWritingTasks(listBlueprintWritingTasks(blueprint));
}

export async function loadWritingTask({
  blueprintId,
  language,
  taskKey,
}: {
  blueprintId: string | null | undefined;
  language: string;
  taskKey: string;
}) {
  const blueprint = blueprintId ? await readLearnerExamBlueprint({ blueprintId, language }) : null;
  return getBlueprintWritingTasks(blueprint).get(taskKey);
}
