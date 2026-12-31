"use client";

import { useExtracted } from "next-intl";

export function usePathStageName() {
  const t = useExtracted();

  return (number: number): string =>
    t({
      description:
        "Names one of the numbered parts of a learning plan, each up to four lessons long.",
      message: "Stage {number, number}",
      values: { number },
    });
}

/** A run of stages under one row: "Stages 31–33". */
export function usePathStagesName() {
  const t = useExtracted();

  return ({ first, last }: { first: number; last: number }): string =>
    t({
      description:
        "Names a run of numbered parts of a learning plan listed as one row, such as “Stages 31–33”.",
      message: "Stages {first, number}–{last, number}",
      values: { first, last },
    });
}
