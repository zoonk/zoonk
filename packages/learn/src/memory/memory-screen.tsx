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
import { ListGroup } from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { useChangeSaveFailed } from "../_components/save-error";
import { SettingRow, SwitchSettingRow } from "../_components/setting-rows";
import { findRowMenu, useKeepFocus } from "../_utils/use-keep-focus";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { MemoryFactRow } from "./memory-fact-row";
import { type MemoryCategory, MemoryCategoryName } from "./memory-labels";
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

const CATEGORY_ORDER: MemoryCategory[] = [
  "goals",
  "background",
  "routine",
  "preferences",
  "learning",
  "context",
];

function groupByCategory(facts: MemoryFactView[]) {
  return CATEGORY_ORDER.map((category) => ({
    category,
    facts: facts.filter((fact) => fact.category === category),
  })).filter((group) => group.facts.length > 0);
}

function findMemoryScreen() {
  return document.querySelector("[data-slot=memory-screen]");
}

/** The control that stays when the last note goes. */
function findMemorySwitch() {
  return findMemoryScreen()?.querySelector<HTMLElement>("[role=switch]");
}

/** Memory's switch, named for what it does; without `memory`, its room while memory loads. */
export function MemorySwitchRow({
  memory,
}: {
  memory?: { enabled: boolean; setEnabled: (enabled: boolean) => void };
}) {
  const t = useExtracted();
  const label = t("Remember things about you");

  const description = t(
    "Makes lessons and plans fit your life. When off, your notes stay here, unused.",
  );

  return (
    <ListGroup>
      {memory ? (
        <SwitchSettingRow
          checked={memory.enabled}
          description={description}
          label={label}
          onCheckedChange={memory.setEnabled}
        />
      ) : (
        <SettingRow description={description} label={label}>
          <span aria-hidden="true" className="h-[18.4px] w-8 shrink-0" />
        </SettingRow>
      )}
    </ListGroup>
  );
}

/** A removed note is offered back in a toast, so the list only closes the row's gap. */
function useUndoToast(undo: MemoryActions["undo"]) {
  const t = useExtracted();
  const removed = t("Removed from memory");
  const undoLabel = t("Undo");
  const failed = t("Couldn't undo. Try again.");
  const changed = t("Couldn't undo. It changed since.");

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

function useMemoryScreen({ actions, memory }: { actions: MemoryActions; memory: MemoryView }) {
  const [facts, editFacts] = useOptimistic(memory.facts, applyFactEdit);
  const [enabled, setOptimisticEnabled] = useOptimistic(memory.enabled);
  const { run } = useOptimisticSave();
  const offerUndo = useUndoToast(actions.undo);
  const saveFailed = useChangeSaveFailed();
  const keepFocus = useKeepFocus(facts, findMemorySwitch);

  return {
    enabled,
    facts,
    removeFact: (factId: string) => {
      const shown = groupByCategory(facts).flatMap((group) => group.facts);
      const index = shown.findIndex((fact) => fact.id === factId);
      keepFocus(() => findRowMenu(findMemoryScreen(), index));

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

export function MemoryScreen({ actions, memory }: { actions: MemoryActions; memory: MemoryView }) {
  const t = useExtracted();
  const screen = useMemoryScreen({ actions, memory });
  const groups = groupByCategory(screen.facts);

  return (
    <div className="flex flex-col gap-7" data-slot="memory-screen">
      <MemorySwitchRow memory={screen} />

      {groups.length === 0 && screen.enabled && (
        <p className="text-muted-foreground text-sm">
          {t("Nothing yet. What you share shows up here as you study and chat.")}
        </p>
      )}

      {groups.map((group) => (
        <PageSection aria-labelledby={`memory-${group.category}`} key={group.category}>
          <PageSectionHeader>
            <PageSectionTitle id={`memory-${group.category}`}>
              <MemoryCategoryName category={group.category} />
            </PageSectionTitle>
          </PageSectionHeader>

          <ListGroup as="ul">
            {group.facts.map((fact) => (
              <MemoryFactRow
                fact={fact}
                memoryEnabled={screen.enabled}
                key={fact.id}
                onDelete={() => screen.removeFact(fact.id)}
                onEdit={(statement) => screen.updateFact(fact.id, statement)}
              />
            ))}
          </ListGroup>
        </PageSection>
      ))}
    </div>
  );
}
