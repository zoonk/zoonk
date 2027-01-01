import { formatExamName } from "@zoonk/core/exams/exam-name";

/** An exam with its job, phase or paper: several of one exam's would read the same without it. */
export function examName({ exam, role }: { exam: { name: string }; role: string | null }): string {
  return formatExamName({ name: exam.name, role });
}
