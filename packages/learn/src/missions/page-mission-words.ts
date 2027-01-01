import { type PageMissionStepKey } from "@zoonk/core/people/mission/contract";
import { useExtracted } from "next-intl";

export function usePageStepNames(): Record<PageMissionStepKey, string> {
  const t = useExtracted();

  return {
    line: t("Say what you do"),
    photo: t("Add a photo"),
    publish: t("Publish"),
    work: t("Add your work"),
  };
}
