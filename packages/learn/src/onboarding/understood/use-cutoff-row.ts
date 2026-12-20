import { type TargetCutoff } from "@zoonk/core/exams/cutoffs/target-cutoff-contract";
import { useExtracted } from "next-intl";
import { useCutoffWords } from "../../exam/target-cutoff";
import { type UnderstoodRow } from "./use-understood-rows";

export function useCutoffRow() {
  const t = useExtracted();
  const words = useCutoffWords();

  return (cutoff: TargetCutoff | null): UnderstoodRow | null =>
    cutoff && {
      id: "cutoff",
      label: t("Last cut-off"),
      note: words.detail(cutoff),
      // Named by its site: a search's page titles are often file names ("Notas-minimas.pdf").
      source: { title: null, url: cutoff.source.url },
      value: words.score(cutoff),
    };
}
