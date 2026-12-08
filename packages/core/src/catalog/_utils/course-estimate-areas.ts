import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type CourseOutlineChapter } from "../../goals/_utils/course-plan-graph";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type PlanGraph } from "../../plans/planner/plan-state";

export function getCourseEstimateAreas({
  chapters,
  graph,
  structure,
}: {
  chapters: readonly CourseOutlineChapter[];
  graph: PlanGraph;
  structure: ExamStructure | null;
}): Map<string, string> {
  const areas = [
    ...new Set([
      ...chapters.flatMap((chapter) => chapter.area ?? []),
      ...graph.skills.flatMap((skill) => skill.area ?? []),
    ]),
  ];

  const subjects = structure?.subjects ?? [];
  const matches = matchAreasToSubjects({ areas, subjects });

  return new Map(
    areas.map((area) => {
      const subject = subjects[matches.get(area) ?? -1];

      const parent = subject?.partOf
        ? subjects.find((item) => item.name === subject.partOf)
        : subject;

      return [area, parent?.shortName || parent?.name || area];
    }),
  );
}
