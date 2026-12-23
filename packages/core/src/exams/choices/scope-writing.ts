import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listWrittenTasks } from "../../library/exams/written-tasks";
import { getWritingScope } from "../essays/_utils/writing-scope";
import { type ExamPicks } from "./exam-choices";

type Section = NonNullable<ExamStructure["mock"]>["sections"][number];
type Exam = { picks: ExamPicks; whole: ExamStructure };

function hasWrittenSection({ mock }: Pick<ExamStructure, "mock">): boolean {
  return mock?.sections.some((section) => section.kind === "written") ?? false;
}

/** The section with the tasks the learner can write; null when it leaves them none. */
export function scopeSectionTasks({
  includePendingWriting,
  picks,
  section,
  whole,
}: Exam & { includePendingWriting: boolean; section: Section }): Section | null {
  if (section.kind !== "written" || !section.tasks?.length) {
    return section;
  }

  const tasks = section.tasks.filter(({ description, subjects }) => {
    const scope = getWritingScope({
      picks,
      structure: whole,
      task: { description, paper: section.name, subjects: subjects ?? null },
    });

    return scope.available || (includePendingWriting && scope.missingChoices.length > 0);
  });

  return tasks.length > 0 ? { ...section, tasks } : null;
}

/** An essay format left without its written section would read as an essay the learner still writes. */
export function scopeFormats({
  mock,
  picks,
  whole,
}: Exam & { mock: ExamStructure["mock"] }): ExamStructure["formats"] {
  const writes =
    mock && hasWrittenSection(whole)
      ? hasWrittenSection({ mock })
      : listWrittenTasks({ structure: whole }).some((task) => {
          const scope = getWritingScope({ picks, structure: whole, task });
          return scope.available || scope.missingChoices.length > 0;
        });

  return writes ? whole.formats : whole.formats.filter(({ kind }) => kind !== "essay");
}
