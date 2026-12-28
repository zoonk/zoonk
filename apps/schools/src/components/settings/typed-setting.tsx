"use client";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zoonk/ui/components/input-group";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** A setting somebody types, the only kind that waits for Save, which is in the box while the words are new. */
export function TypedSetting({
  busy,
  onSave,
  required = false,
  saved,
  ...input
}: Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "defaultValue" | "onChange" | "required" | "value"
> & { busy: boolean; onSave: (typed: string) => void; required?: boolean; saved: string }) {
  const t = useExtracted();
  const [typed, setTyped] = useState(saved);
  const next = typed.trim();
  const canSave = next !== saved && (next !== "" || !required);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (canSave && !busy) {
          onSave(next);
        }
      }}
    >
      <InputGroup>
        <InputGroupInput
          autoComplete="off"
          onChange={(event) => setTyped(event.target.value)}
          value={typed}
          {...input}
        />
        {canSave && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton busy={busy} type="submit" variant="default">
              {t("Save")}
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    </form>
  );
}
