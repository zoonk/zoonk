"use client";

import { StepPage } from "@/components/setup/step-page";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";

/** Asked once, of an older student on a device their class doesn't share yet. */
export function DeviceStep({
  isEntering,
  onPicked,
}: {
  isEntering: boolean;
  onPicked: (isShared: boolean) => void;
}) {
  const t = useExtracted();

  return (
    <StepPage picture={null} title={t("Whose device is this?")}>
      <Doors aria-busy={isEntering}>
        <Door
          kind="laptop"
          open={{ onClick: () => !isEntering && onPicked(false) }}
          title={t("Mine")}
        >
          {t("You stay logged in for a month")}
        </Door>
        <Door
          kind="school"
          open={{ onClick: () => !isEntering && onPicked(true) }}
          title={t({
            description: "[device] Whose device it is, beside “Mine”: one the school lends.",
            id: "schoolsDevice",
            message: "The school’s",
          })}
        >
          {t("You’re logged out tonight")}
        </Door>
      </Doors>
    </StepPage>
  );
}
