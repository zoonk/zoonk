"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { FormSheet } from "@zoonk/learn/_components/form-sheet";

export function FactSheet({
  disabled = false,
  done,
  later,
  onDone,
  ...sheet
}: Pick<
  React.ComponentProps<typeof FormSheet>,
  "busy" | "children" | "description" | "onClose" | "title"
> & { disabled?: boolean; done: string; later?: React.ReactNode; onDone: () => void }) {
  return (
    <FormSheet
      actions={
        <>
          {later}
          <EnterButton busy={sheet.busy} disabled={disabled} size="lg" type="submit">
            {done}
          </EnterButton>
        </>
      }
      onSubmit={onDone}
      {...sheet}
    />
  );
}
