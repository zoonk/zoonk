"use client";

import { type MemoryFactView } from "@zoonk/core/memory/memory-contract";
import { MAX_MEMORY_STATEMENT_LENGTH } from "@zoonk/core/memory/memory-limits";
import { EyeIcon, MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TextItemRow } from "../_components/text-item-row";
import { MemoryFactSource } from "./memory-fact-source";

export function MemoryFactRow({
  fact,
  memoryEnabled,
  onDelete,
  onEdit,
}: {
  fact: MemoryFactView;
  memoryEnabled: boolean;
  onDelete: () => void;
  /** Resolves to whether the new statement was saved; until then the sheet keeps it. */
  onEdit: (statement: string) => Promise<boolean>;
}) {
  const t = useExtracted();

  return (
    <TextItemRow
      leading={
        fact.origin === "noticed" ? (
          <EyeIcon aria-hidden="true" />
        ) : (
          <MessageCircleIcon aria-hidden="true" />
        )
      }
      menuNote={<MemoryFactSource fact={fact} />}
      muted={!memoryEnabled}
      onDelete={onDelete}
      onEdit={onEdit}
      sheet={{
        description: t({
          description: '"It" is the note Zoonk keeps about the learner, edited in this dialog.',
          message: "Say it the way it’s true for you.",
        }),
        label: t("What Zoonk remembers"),
        maxLength: MAX_MEMORY_STATEMENT_LENGTH,
        title: t({
          description: "A memory is one fact Zoonk remembers about the learner.",
          message: "Edit memory",
        }),
      }}
      slot="memory-fact"
      text={fact.statement}
    />
  );
}
