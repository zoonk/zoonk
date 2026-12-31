"use client";

import { MAX_GOAL_TITLE_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { useExtracted } from "next-intl";
import { EditTextDialog } from "../_components/edit-text-dialog";
import { useSheetSave } from "../_utils/use-sheet-save";

export function RenameGoalDialog({
  displayName,
  onRename,
  onClose,
}: {
  displayName: string;
  onRename: (name: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useExtracted();
  const save = useSheetSave();

  return (
    <EditTextDialog
      label={t({
        description: "[item-name] A learning goal's name, not a person's name",
        id: "goalDisplayName",
        message: "Name",
      })}
      maxLength={MAX_GOAL_TITLE_LENGTH}
      onClose={onClose}
      onSave={(name) => save(() => onRename(name))}
      title={t("Rename goal")}
      value={displayName}
    />
  );
}
