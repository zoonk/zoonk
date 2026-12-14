"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { useStillMounted } from "../_utils/use-still-mounted";
import { useSharedRequest, useSharedState } from "./layout-shared";
import { usePlanScreen } from "./plan-context";
import { useReportEditorChange } from "./plan-editor-change-context";

/**
 * Undo for a change the learner made. `refused` once the plan moved on since the change (another
 * change, or another device), so Undo gives way to the note that says so.
 */
export function useUndoChange({
  change,
  onUndone,
}: {
  change: Pick<PathChangeView, "id">;
  onUndone?: () => void;
}) {
  const { actions } = usePlanScreen();
  const editor = useReportEditorChange();
  const [isPending, startTransition] = useTransition();
  const t = useExtracted();
  const undoFailed = useChangeSaveFailed(t("Couldn't undo. Try again."));
  const isMounted = useStillMounted();
  const request = useSharedRequest("undo", isPending);
  const [refusedId, setRefusedId] = useSharedState<string | null>("undoRefused", null);

  const undo = () => {
    startTransition(async () => {
      request.start();

      const { data: reply } = await safeAsync(() =>
        untilNavigation(actions.decide({ changeId: change.id, status: "undone" })),
      );

      if (reply === LEFT) {
        return;
      }

      startTransition(() => {
        if (reply === "refused") {
          setRefusedId(change.id);
          return;
        }

        if (reply !== "saved") {
          undoFailed();
          return;
        }

        editor.undo(change.id);

        if (isMounted()) {
          onUndone?.();
        }
      });
    });
  };

  return { isPending: request.busy, refused: refusedId === change.id, undo };
}
