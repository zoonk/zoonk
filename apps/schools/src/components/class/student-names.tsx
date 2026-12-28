import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** A class can share a mistake. Past these, the rest are a number. */
const MOST_NAMED = 6;

/** Which students something is about, by what they're called in their class. */
export function StudentNames({
  className,
  most = MOST_NAMED,
  students,
}: {
  className?: string;
  most?: number;
  students: readonly { name: { short: string } }[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const more = students.length - most;

  const names = [
    ...students.slice(0, most).map(({ name }) => name.short),
    ...(more > 0 ? [t("{count, plural, one {# more} other {# more}}", { count: more })] : []),
  ];

  return <span className={className}>{new Intl.ListFormat(locale).format(names)}</span>;
}
