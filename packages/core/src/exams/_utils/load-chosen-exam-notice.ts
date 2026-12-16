import "server-only";
import { type Goal } from "@zoonk/db";
import { getPastQuestionsSource } from "../../library/exams/subject-questions";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { type ExamPicks, toChosenStructure } from "../choices/exam-choices";
import { loadExamPicks } from "../choices/load-exam-choices";
import { formatExamName } from "../exam-name";

export async function loadChosenExamNotice({
  blueprint: knownBlueprint,
  goal,
  picks: knownPicks,
}: {
  blueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>;
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language">;
  picks?: ExamPicks;
}) {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return null;
  }

  const [blueprint, picks] = await Promise.all([
    knownBlueprint === undefined
      ? loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
      : knownBlueprint,
    knownPicks ?? loadExamPicks(goal.id),
  ]);

  if (!blueprint) {
    return null;
  }

  const content = readLearnerExamContent(blueprint);
  const structure = toChosenStructure({ picks, structure: content.structure });
  const name = formatExamName(blueprint);

  return {
    ...content,
    blueprint: { id: blueprint.id, language: blueprint.language },
    excluded: content.structure.subjects.filter(
      (subject) => !structure.subjects.some((kept) => kept.name === subject.name),
    ),
    fromMaterial: blueprint.ownerId !== null,
    name,
    questionsSource: getPastQuestionsSource({ examName: name, structure }),
    structure,
  };
}
