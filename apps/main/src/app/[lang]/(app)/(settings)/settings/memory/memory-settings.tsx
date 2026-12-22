"use client";

import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type MemoryActions, MemoryScreen } from "@zoonk/learn/memory/memory-screen";
import {
  deleteMemoryFactAction,
  setMemoryEnabledAction,
  undoMemoryChangesAction,
  updateMemoryFactAction,
} from "@zoonk/learner-web/settings/memory-actions";

export function MemorySettings({ memory }: { memory: MemoryView }) {
  const actions: MemoryActions = {
    deleteFact: deleteMemoryFactAction,
    setEnabled: setMemoryEnabledAction,
    undo: undoMemoryChangesAction,
    updateFact: updateMemoryFactAction,
  };

  return <MemoryScreen actions={actions} memory={memory} />;
}
