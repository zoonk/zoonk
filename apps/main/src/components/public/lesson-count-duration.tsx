import { useExtracted } from "next-intl";

export function LessonCountDuration({ count, duration }: { count: number; duration: string }) {
  const t = useExtracted();

  return t("{count, plural, one {# lesson} other {# lessons}} · {duration}", { count, duration });
}
