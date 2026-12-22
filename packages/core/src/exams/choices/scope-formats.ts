import { type ExamStructure } from "../../library/exams/blueprint-contract";

function hasWrittenSection({ mock }: Pick<ExamStructure, "mock">): boolean {
  return mock?.sections.some((section) => section.kind === "written") ?? false;
}

/** Without its written sections, an exam's essay format would read as an essay the learner still writes. */
export function scopeFormats({
  mock,
  whole,
}: {
  mock: ExamStructure["mock"];
  whole: ExamStructure;
}): ExamStructure["formats"] {
  return mock && hasWrittenSection(whole) && !hasWrittenSection({ mock })
    ? whole.formats.filter(({ kind }) => kind !== "essay")
    : whole.formats;
}
