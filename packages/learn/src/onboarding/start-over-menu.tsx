"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type OnboardingBar } from "./onboarding-host";

const MENU_ROW_CLASS = "flex-col items-start gap-0.5 py-2";

type MenuProps = {
  disabled: boolean;
  finishLater: NonNullable<OnboardingBar["leave"]>;
  /** Shown only on the questions about the learner. */
  onDeclineProfile?: () => void;
  /** Skips the rest of the questions about the learner, for now. */
  onSkipProfile?: () => void;
  onStartOver: () => void;
};

function OnboardingBarMenu({
  disabled,
  finishLater,
  onDeclineProfile,
  onSkipProfile,
  onStartOver,
}: MenuProps) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            busy={finishLater.busy}
            edge="end"
            icon={<EllipsisIcon aria-hidden="true" />}
            size="icon-bar"
            variant="ghost"
          />
        }
      >
        <span className="sr-only">
          {t({
            description:
              "[other-options] A menu or section of other options and links, like an app's “More” menu.",
            message: "More",
          })}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem
          className={MENU_ROW_CLASS}
          disabled={finishLater.disabled}
          onClick={finishLater.onPress}
        >
          {t("Finish later")}
          <span className="text-muted-foreground text-xs">{t("Your answers are kept")}</span>
        </DropdownMenuItem>

        {onSkipProfile && (
          <DropdownMenuItem className={MENU_ROW_CLASS} disabled={disabled} onClick={onSkipProfile}>
            {t({
              description: "Skips every remaining question about the learner in this setup.",
              message: "Skip all",
            })}
            <span className="text-muted-foreground text-xs">
              {t("Skip the rest of the questions about you")}
            </span>
          </DropdownMenuItem>
        )}

        {onDeclineProfile && (
          <DropdownMenuItem
            className={MENU_ROW_CLASS}
            disabled={disabled}
            onClick={onDeclineProfile}
          >
            {t("Don't ask me these again")}
            <span className="text-muted-foreground text-xs">
              {t("You can still answer them anytime in Settings › About you.")}
            </span>
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          aria-haspopup="dialog"
          className={MENU_ROW_CLASS}
          disabled={disabled}
          onClick={onStartOver}
        >
          {t("Start over")}
          <span className="text-muted-foreground text-xs">{t("Clears your answers")}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function StartOverMenu({ onStartOver, ...menu }: MenuProps) {
  const t = useExtracted();
  const [confirming, setConfirming] = useState(false);

  return (
    <AlertDialog onOpenChange={setConfirming} open={confirming}>
      <OnboardingBarMenu {...menu} onStartOver={() => setConfirming(true)} />

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Start over?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("Your answers for this goal are cleared, and you type a goal again.")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setConfirming(false);
              onStartOver();
            }}
          >
            {t("Start over")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function StartOverMenuSkeleton() {
  return (
    <Button
      aria-hidden="true"
      disabled
      edge="end"
      icon={<EllipsisIcon aria-hidden="true" />}
      size="icon-bar"
      variant="ghost"
    />
  );
}

export function StepsBarEnd({
  canSkipAll,
  disabled,
  finishLater,
  onSkipProfile,
  onStartOver,
  profile,
}: {
  canSkipAll: boolean;
  disabled: boolean;
  finishLater: NonNullable<OnboardingBar["leave"]>;
  onSkipProfile: (forever: boolean) => void;
  onStartOver: () => void;
  /** Whether the screen is one of the questions about the learner. */
  profile: boolean;
}) {
  return (
    <StartOverMenu
      disabled={disabled}
      finishLater={finishLater}
      onDeclineProfile={profile ? () => onSkipProfile(true) : undefined}
      onSkipProfile={canSkipAll ? () => onSkipProfile(false) : undefined}
      onStartOver={onStartOver}
    />
  );
}
