"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ChosenSchool } from "./chosen-school";
import { StepPage } from "./step-page";

/** What they chose, when they're back from logging in. Only their own press opens it, here or before. */
export function ReadyStep({
  chosen,
  onOpen,
  opening,
}: {
  chosen: ChosenSchool;
  onOpen: (chosen: ChosenSchool) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const country = new Intl.DisplayNames(locale, { type: "region" });

  const where =
    chosen.from === "list"
      ? chosen.town
      : [chosen.from === "typed" && chosen.town, country.of(chosen.place)]
          .filter(Boolean)
          .join(", ");

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={opening} onClick={() => onOpen(chosen)}>
              {t("Continue")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      title={chosen.name}
    >
      {where && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <MapPinIcon aria-hidden="true" className="size-4 shrink-0" />
          {where}
        </p>
      )}
    </StepPage>
  );
}
