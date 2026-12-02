import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { parsePlanGraph } from "../../../plans/planner/plan-state";
import { colorExamAreas, getExamAreaColor } from "../../exam-area-colors";
import { type ExamMap } from "../../map/exam-map";
import { type ExamMockProgress, type ExamView } from "../exam-view-contract";

export function colorExamViewAreas({
  graph,
  includesMockExams,
  notice,
  map,
  progress,
}: {
  graph: unknown;
  includesMockExams: boolean;
  notice: ExamStructure | null;
  map: ExamMap | null;
  progress: ExamMockProgress | null;
}): Pick<ExamView, "map" | "progress"> {
  const colorFor = getExamAreaColor({ graph: parsePlanGraph(graph), structure: notice });

  return {
    map: map && { ...map, subjects: colorExamAreas({ areas: map.subjects, colorFor }) },
    progress:
      includesMockExams && progress
        ? { ...progress, subjects: colorExamAreas({ areas: progress.subjects, colorFor }) }
        : null,
  };
}
