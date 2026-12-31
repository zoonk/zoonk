"use client";

import { FormSheet } from "@zoonk/learn/_components/form-sheet";
import { type SheetState } from "./use-sheets";

/** What a course, a chapter or a lesson is called fits a list, and what it covers fits two lines. */
export const MAX_PART_TITLE = 120;
export const MAX_PART_TEXT = 600;

/** A `FormSheet` whose fields wait too while they're on their way, so nothing typed then is lost. */
export function PartDrawer({
  busy,
  children,
  footer,
  sheet: { isOpen, onClose },
  ...form
}: Pick<React.ComponentProps<typeof FormSheet>, "children" | "onSubmit" | "title"> & {
  busy: boolean;
  footer: React.ReactNode;
  sheet: SheetState;
}) {
  return (
    <FormSheet actions={footer} busy={busy} isOpen={isOpen} onClose={onClose} {...form}>
      <fieldset className="flex flex-col gap-6" disabled={busy}>
        {children}
      </fieldset>
    </FormSheet>
  );
}
