import { type ItemWait } from "@zoonk/core/schools/library/library-contract";
import { useExtracted } from "next-intl";

/** Why there's none of ours, where a teacher could wait for one. A school's own topic never has one. */
export function useWaitWords(wait: ItemWait | null): string | null {
  const t = useExtracted();

  const words: Partial<Record<ItemWait["kind"], string>> = {
    needsPlan: t("We make it once your school picks a plan."),
    stopped: t("It didn’t pass our checks, so we’re looking at it."),
    tooYoung: t("We don’t write for this age yet."),
  };

  return (wait && words[wait.kind]) ?? null;
}
