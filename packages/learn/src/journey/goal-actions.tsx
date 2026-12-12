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
import { DropdownMenuGroup, DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { ArchiveIcon, PauseIcon, PencilIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { RenameGoalDialog } from "./rename-goal-dialog";
import { useGoalLimitText } from "./resume-goal-bar";

type GoalStatusChange = "active" | "archived" | "paused";

export type GoalStatusOutcome = "failed" | "limitReached" | "saved";

/**
 * The host reads the page again once a change is saved, and leaves it once the goal is archived. A
 * change answers null when the learner left before it did: the screen they left has nothing to say.
 */
export type GoalStatusControl = {
  onRename?: (displayName: string) => Promise<boolean>;
  onSetStatus: (status: GoalStatusChange) => Promise<GoalStatusOutcome | null>;
  status: "active" | "completed" | "paused";
};

/** Said in a toast: the menu has closed by then. */
function useStatusError() {
  const saveFailed = useChangeSaveFailed();
  const limitText = useGoalLimitText();

  return (outcome: GoalStatusOutcome) => {
    if (outcome === "limitReached") {
      showErrorToast(limitText);
    } else {
      saveFailed();
    }
  };
}

export function useSetGoalStatus(onSetStatus: GoalStatusControl["onSetStatus"] | null) {
  const showError = useStatusError();
  const [isPending, startTransition] = useTransition();

  const setStatus = (status: GoalStatusChange) => {
    if (!onSetStatus) {
      return;
    }

    startTransition(async () => {
      const { data: outcome, error } = await safeAsync(() => untilNavigation(onSetStatus(status)));

      if (outcome === LEFT) {
        return;
      }

      if (error) {
        showError("failed");
      } else if (outcome && outcome !== "saved") {
        showError(outcome);
      }
    });
  };

  return { isPending, setStatus };
}

export function useGoalMenu(control: GoalStatusControl | null) {
  const [archiving, setArchiving] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const { isPending, setStatus } = useSetGoalStatus(control?.onSetStatus ?? null);

  return {
    archive: () => {
      setArchiving(false);
      setStatus("archived");
    },
    archiving,
    control,
    isPending,
    renaming,
    setArchiving,
    setRenaming,
    setStatus,
  };
}

export type GoalMenu = ReturnType<typeof useGoalMenu>;

export function GoalMenuItems({ menu }: { menu: GoalMenu }) {
  const t = useExtracted();
  const { control } = menu;

  if (!control) {
    return null;
  }

  return (
    <DropdownMenuGroup>
      {control.onRename && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={() => menu.setRenaming(true)}>
          <PencilIcon aria-hidden="true" />
          {t("Rename goal")}
        </DropdownMenuItem>
      )}

      {control.status === "active" && (
        <DropdownMenuItem onClick={() => menu.setStatus("paused")}>
          <PauseIcon aria-hidden="true" />
          {t("Pause goal")}
        </DropdownMenuItem>
      )}

      {control.status === "paused" && (
        <DropdownMenuItem onClick={() => menu.setStatus("active")}>
          <PlayIcon aria-hidden="true" />
          {t("Resume goal")}
        </DropdownMenuItem>
      )}

      <DropdownMenuItem aria-haspopup="dialog" onClick={() => menu.setArchiving(true)}>
        <ArchiveIcon aria-hidden="true" />
        {t("Archive goal")}
      </DropdownMenuItem>
    </DropdownMenuGroup>
  );
}

export function GoalMenuDialogs({ goalTitle, menu }: { goalTitle: string; menu: GoalMenu }) {
  const { control } = menu;

  if (!control) {
    return null;
  }

  return (
    <>
      {menu.renaming && control.onRename && (
        <RenameGoalDialog
          displayName={goalTitle}
          onClose={() => menu.setRenaming(false)}
          onRename={control.onRename}
        />
      )}

      <ArchiveGoalDialog
        onArchive={menu.archive}
        onOpenChange={menu.setArchiving}
        open={menu.archiving}
      />
    </>
  );
}

export function ArchiveGoalDialog({
  onArchive,
  onOpenChange,
  open,
}: {
  onArchive: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Archive this goal?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("Archived goals leave Today and the Plan. What you learned stays in your progress.")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onArchive}>{t("Archive")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
