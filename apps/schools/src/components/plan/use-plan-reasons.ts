"use client";

import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";

/** Why a plan couldn't be saved, moved or changed, in this screen's words. */
export function usePlanReasons() {
  const t = useExtracted();

  return {
    changedElsewhere: t("This plan was changed somewhere else. Here’s how it is now."),
    empty: t("Write what to change first."),
    failed: t("It couldn’t be changed. Try again."),
    noTime: t("This class has no empty time in the next weeks."),
    notAboutThis: t("Say what to change in this class, such as its length or what you don’t have."),
    notThere: t("This class doesn’t meet then."),
    taken: t("There’s already a plan at that time."),
    taught: t("This class was already taught."),
    tooMany: t("That’s all for today. You can change plans again tomorrow."),
  };
}

export function usePlanChange() {
  const router = useRouter();
  const refresh = () => router.refresh();

  return useChange(usePlanReasons(), {
    onRefused: { changedElsewhere: refresh, notThere: refresh, taken: refresh },
  });
}
