import { useExtracted } from "next-intl";

/** How many students, and never a number for a handful of them. */
export function useStudentCount() {
  const t = useExtracted();

  return (count: number | null) =>
    count === null
      ? t("Fewer than 5 students")
      : t("{count, plural, =0 {# students} one {# student} other {# students}}", { count });
}
