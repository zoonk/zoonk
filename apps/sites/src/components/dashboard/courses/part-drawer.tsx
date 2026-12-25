"use client";

import { FormSheet } from "@zoonk/learn/_components/form-sheet";

/** What a course, a chapter or a lesson is called fits a list, and what it covers fits two lines. */
export const MAX_PART_TITLE = 120;
export const MAX_PART_TEXT = 600;

/** A `FormSheet` whose fields wait too while they're on their way, so nothing typed then is lost. */
export function PartDrawer({ children, ...sheet }: React.ComponentProps<typeof FormSheet>) {
  return (
    <FormSheet {...sheet}>
      <fieldset className="flex flex-col gap-6" disabled={sheet.busy}>
        {children}
      </fieldset>
    </FormSheet>
  );
}
