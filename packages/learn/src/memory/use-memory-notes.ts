"use client";

import {
  type MemoryChange,
  type MemoryChangeReference,
  type MemoryFactView,
  type MemoryView,
} from "@zoonk/core/memory/memory-contract";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { type FocusTarget, useKeepFocus } from "../_utils/use-keep-focus";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { type MemoryUndoOutcome, toMemoryChangeReferences } from "./memory-updated";

export type MemoryActions = {
  deleteFact: (factId: string) => Promise<MemoryChange | null>;
  setEnabled: (enabled: boolean) => Promise<boolean>;
  undo: (changes: MemoryChangeReference[]) => Promise<MemoryUndoOutcome>;
  updateFact: (input: { factId: string; statement: string }) => Promise<boolean>;
};

type FactEdit = { id: string; statement: string | null };

function applyFactEdit(facts: MemoryFactView[], edit: FactEdit): MemoryFactView[] {
  if (edit.statement === null) {
    return facts.filter((fact) => fact.id !== edit.id);
  }

  const { statement } = edit;
  return facts.map((fact) => (fact.id === edit.id ? { ...fact, statement } : fact));
}

/** A removed note is offered back in a toast, so the list only closes the row's gap. */
function useUndoToast(undo: MemoryActions["undo"]) {
  const t = useExtracted();
  const removed = t("Removed from memory");
  const undoLabel = t("Undo");
  const failed = t("Couldn’t undo. Try again.");
  const changed = t("Couldn’t undo. It changed since.");

  return (change: MemoryChange) => {
    const references = toMemoryChangeReferences([change]);

    async function restore() {
      const { data: outcome } = await safeAsync(() => untilNavigation(undo(references)));

      if (outcome === "conflict") {
        showErrorToast(changed);
      } else if (outcome !== LEFT && outcome !== "undone") {
        showErrorToast(failed, { label: undoLabel, onClick: restore });
      }
    }

    showSuccessToast(removed, { label: undoLabel, onClick: restore });
  };
}

/** What Zoonk remembers and its switch, changed on the screen while each change saves. */
export function useMemoryNotes({
  actions,
  memory,
  whenEmpty,
}: {
  actions: MemoryActions;
  memory: MemoryView;
  /** The control focus moves to once the last note goes. */
  whenEmpty: FocusTarget;
}) {
  const [facts, editFacts] = useOptimistic(memory.facts, applyFactEdit);
  const [enabled, setOptimisticEnabled] = useOptimistic(memory.enabled);
  const { run } = useOptimisticSave();
  const offerUndo = useUndoToast(actions.undo);
  const saveFailed = useChangeSaveFailed();
  const keepFocus = useKeepFocus(facts, whenEmpty);

  return {
    enabled,
    facts,
    /** `focusNext` is the control focus moves to once the row is gone. */
    removeFact: (factId: string, focusNext: FocusTarget) => {
      keepFocus(focusNext);

      run(
        () => editFacts({ id: factId, statement: null }),
        () => actions.deleteFact(factId),
        offerUndo,
      );
    },
    setEnabled: (next: boolean) =>
      run(
        () => setOptimisticEnabled(next),
        () => actions.setEnabled(next),
      ),
    /** Called inside the edit sheet's save, so the row shows the new text while it saves. */
    updateFact: async (factId: string, statement: string) => {
      editFacts({ id: factId, statement });
      const saved = await untilNavigation(actions.updateFact({ factId, statement }));

      if (saved === LEFT) {
        return false;
      }

      if (!saved) {
        saveFailed();
      }

      return saved;
    },
  };
}
