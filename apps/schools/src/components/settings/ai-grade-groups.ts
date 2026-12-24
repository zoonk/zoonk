import { type AiSettings } from "@zoonk/core/schools/ai/ai-settings";

type Grade = AiSettings["stages"][number]["grades"][number];

/** Neighboring grades of a stage that get the same help under the same limit, shown as one card. */
export function groupGrades({ stages }: Pick<AiSettings, "stages">): Grade[][] {
  return stages.flatMap(({ grades }) => {
    const starts = grades.flatMap((grade, index) => {
      const before = grades[index - 1];
      return before?.help === grade.help && before.most === grade.most ? [] : [index];
    });

    return starts.map((start, index) => grades.slice(start, starts[index + 1]));
  });
}
