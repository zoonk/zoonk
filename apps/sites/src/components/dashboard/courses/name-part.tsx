"use client";

import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PartDrawer } from "./part-drawer";
import { type SheetState } from "./use-sheets";

/** One name for something new: a course of the page, its chapter or its lesson. */
export function NamePart({
  before,
  busy,
  children,
  isReady = true,
  label,
  onSend,
  send,
  sheet,
  title,
}: {
  /** What it asks first. */
  before?: React.ReactNode;
  busy: boolean;
  /** What else it asks. */
  children?: React.ReactNode;
  isReady?: boolean;
  label: string;
  onSend: (name: string) => void;
  /** The button's words. */
  send?: string;
  sheet: SheetState;
  title: string;
}) {
  const t = useExtracted();
  const [name, setName] = useState("");
  const isComplete = isReady && name.trim() !== "";

  return (
    <PartDrawer
      busy={busy}
      footer={
        <EnterButton busy={busy} disabled={!isComplete} size="lg" type="submit">
          {send ?? t({ description: "Adds something to a company's page.", message: "Add" })}
        </EnterButton>
      }
      onSubmit={() => {
        if (isComplete && !busy) {
          onSend(name.trim());
        }
      }}
      sheet={sheet}
      title={title}
    >
      {before}
      <TextField
        label={label}
        maxLength={PAGE_LESSON_LIMITS.title}
        onChange={setName}
        value={name}
      />
      {children}
    </PartDrawer>
  );
}
