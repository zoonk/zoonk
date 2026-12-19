import { type UnclearReason } from "@zoonk/utils/goal-clarification";
import { useExtracted } from "next-intl";

export function useClarification(reason?: UnclearReason) {
  const t = useExtracted();

  if (reason === "exam") {
    return {
      description: t("Add its name or what it covers, like “IELTS” or “a biology test on cells”."),
      title: t("Which exam are you taking?"),
    };
  }

  return {
    description: t("Try something like “speak French on my trip” or “pass my driving test”."),
    title: t("What do you want to learn?"),
  };
}
