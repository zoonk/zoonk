import "server-only";
import { listPracticeWritingTasks } from "../../exams/essays/_utils/practice-writing-tasks";
import { indexWritingTasks } from "../../exams/essays/_utils/writing-task-positions";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { readBlockPayload } from "../block-payload";
import { type StudySessionRow } from "./study-session-access";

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

export async function loadSessionWritingTasks({
  blueprint: knownBlueprint,
  fresh,
  session,
}: {
  blueprint?: LearnerExamBlueprint | null;
  fresh?: boolean;
  session: {
    blocks: StudySessionRow["blocks"];
    goal: Pick<NonNullable<StudySessionRow["goal"]>, "examBlueprintId" | "language"> | null;
  };
}) {
  const writingBlocks = session.blocks.flatMap((block) => {
    const { writing } = readBlockPayload(block);
    return block.kind === "produce" && writing ? [{ block, writing }] : [];
  });

  const { examBlueprintId: blueprintId, language } = session.goal ?? {};

  const blueprint =
    knownBlueprint === undefined && blueprintId && language && writingBlocks.length > 0
      ? await (fresh
          ? loadLearnerBlueprint({ examBlueprintId: blueprintId, language })
          : readLearnerExamBlueprint({ blueprintId, language }))
      : knownBlueprint;

  const tasks = listBlueprintWritingTasks(blueprint);
  const keys = new Set(tasks.map(({ key }) => key));

  const removed = new Set(
    writingBlocks.flatMap(({ block, writing }) =>
      blueprintId &&
      block.status !== "completed" &&
      !writing.admissionId &&
      !writing.draft &&
      !keys.has(writing.taskKey)
        ? [block.id]
        : [],
    ),
  );

  return { blueprint, removed, writingTasks: indexWritingTasks(tasks) };
}
