"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { useId, useState } from "react";

/** One web address to read. */
export function AddressField({
  action,
  busy = false,
  example,
  isMain = false,
  label,
  note,
  onAddress,
  onChange,
}: {
  action: string;
  busy?: boolean;
  example: string;
  /** What the screen is for, rather than one of its ways in. */
  isMain?: boolean;
  label: string;
  note?: string;
  onAddress: (url: string) => void;
  onChange?: (url: string) => void;
}) {
  const id = useId();
  const [url, setUrl] = useState("");
  const typed = url.trim();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (typed && !busy) {
          onAddress(typed);
        }
      }}
    >
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          autoCapitalize="none"
          autoComplete="off"
          className="flex-1"
          id={id}
          inputMode="url"
          onChange={(event) => {
            setUrl(event.target.value);
            onChange?.(event.target.value.trim());
          }}
          placeholder={example}
          readOnly={busy}
          spellCheck={false}
          value={url}
        />
        {isMain ? (
          // oxlint-disable-next-line zoonk/main-action-in-bar -- The field's own button, at its end.
          <EnterButton busy={busy} className="h-control" disabled={!typed} size="lg" type="submit">
            {action}
          </EnterButton>
        ) : (
          <Button busy={busy} disabled={!typed} type="submit" variant="outline">
            {action}
          </Button>
        )}
      </div>
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
    </form>
  );
}
