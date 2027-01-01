import { useExtracted } from "next-intl";

/** Said by a screen reader for an amber count on a class's grades. */
export function useMissingName() {
  const t = useExtracted();

  return (count: number): string =>
    t("{count, plural, one {# missing grade} other {# missing grades}}", { count });
}
