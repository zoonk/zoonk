"use client";

import { StepPage } from "@/components/setup/step-page";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SchoolIcon, SmartphoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";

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
    <StepPage title={t("Whose device is this?")}>
      <ListGroup aria-busy={isEntering}>
        <ListRowButton disabled={isEntering} onClick={() => onPicked(false)}>
          <ListRowIcon>
            <SmartphoneIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{t("Mine")}</ListRowTitle>
            <ListRowDescription>{t("You stay logged in for a month")}</ListRowDescription>
          </ListRowContent>
        </ListRowButton>
        <ListRowButton disabled={isEntering} onClick={() => onPicked(true)}>
          <ListRowIcon>
            <SchoolIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{t("The school’s")}</ListRowTitle>
            <ListRowDescription>{t("You’re logged out tonight")}</ListRowDescription>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
    </StepPage>
  );
}
