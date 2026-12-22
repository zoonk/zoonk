"use server";

import { deleteMemoryFact } from "@zoonk/core/memory/delete-memory-fact";
import {
  type MemoryChange,
  type MemoryChangeReference,
  memoryFactUpdateSchema,
  memorySettingsUpdateSchema,
  memoryUndoInputSchema,
} from "@zoonk/core/memory/memory-contract";
import { undoMemoryChanges } from "@zoonk/core/memory/undo-memory-changes";
import { updateMemoryFact } from "@zoonk/core/memory/update-memory-fact";
import { updateMemorySettings } from "@zoonk/core/memory/update-memory-settings";
import { type MemoryUndoOutcome } from "@zoonk/learn/memory/memory-updated";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

export async function setMemoryEnabledAction(enabled: boolean): Promise<boolean> {
  const parsed = memorySettingsUpdateSchema.safeParse({ enabled });

  if (!parsed.success) {
    await logRefusedInput("setMemoryEnabledAction", parsed.error);
    return false;
  }

  const result = await updateMemorySettings(parsed.data);
  return result.status === "updated";
}

export async function updateMemoryFactAction({
  factId,
  statement,
}: {
  factId: string;
  statement: string;
}): Promise<boolean> {
  const parsed = memoryFactUpdateSchema.safeParse({ statement });

  if (!parsed.success) {
    await logRefusedInput("updateMemoryFactAction", parsed.error);
    return false;
  }

  const result = await updateMemoryFact({ factId, input: parsed.data });
  return result.status === "updated";
}

export async function deleteMemoryFactAction(factId: string): Promise<MemoryChange | null> {
  const result = await deleteMemoryFact(factId);
  return result.status === "deleted" ? result.change : null;
}

export async function undoMemoryChangesAction(
  changes: MemoryChangeReference[],
): Promise<MemoryUndoOutcome> {
  const parsed = memoryUndoInputSchema.safeParse({ changes });

  if (!parsed.success) {
    await logRefusedInput("undoMemoryChangesAction", parsed.error);
    return "failed";
  }

  const { status } = await undoMemoryChanges(parsed.data);
  return status === "unauthorized" ? "failed" : status;
}
