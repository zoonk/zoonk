"use client";

import { Switch } from "@zoonk/ui/components/switch";
import { useId } from "react";

/** A switch among a sheet's fields, as tall as they are to press. */
export function SwitchRow({
  detail,
  isOn,
  label,
  onChange,
}: {
  detail?: string;
  isOn: boolean;
  label: string;
  onChange: (isOn: boolean) => void;
}) {
  const id = useId();

  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <label className="flex min-w-0 flex-col" htmlFor={id}>
        <span className="text-base font-medium text-pretty">{label}</span>
        {detail && <span className="text-muted-foreground text-xs text-pretty">{detail}</span>}
      </label>
      <Switch aria-label={label} checked={isOn} id={id} onCheckedChange={onChange} />
    </div>
  );
}
