"use client";

import { DrawerHeader, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../../_utils/locale";
import { RequestMaterialBox } from "../../research/request-material-box";
import { type AttachedSource, type GoalAttachActions } from "../onboarding-actions";

export type EditMaterialProps = {
  attach: GoalAttachActions;
  disabled: boolean;
  onSave: (sources: AttachedSource[]) => void;
  sources: AttachedSource[];
};

export function EditMaterialPopup({
  attach,
  disabled,
  onSave,
  ref,
  sources,
}: EditMaterialProps & { ref: React.Ref<HTMLDivElement> }) {
  const t = useExtracted();
  const language = useAppLocale();
  const kept = sources.filter((item) => item.readStatus !== "unreadable");

  return (
    <DrawerPopup ref={ref}>
      <DrawerHeader closeLabel={t("Close")}>
        <DrawerTitle>{t("Your material")}</DrawerTitle>
      </DrawerHeader>
      <RequestMaterialBox
        action={t("Save")}
        attach={attach}
        busy={disabled}
        language={language}
        retained={kept}
        onReady={onSave}
      />
    </DrawerPopup>
  );
}
