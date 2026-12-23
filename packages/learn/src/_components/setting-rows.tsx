"use client";

import { Switch } from "@zoonk/ui/components/switch";
import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "./list-group";

export function SettingRow({
  children,
  className,
  description,
  descriptionId,
  label,
  leading,
  stacked = false,
  wide = false,
}: {
  children: React.ReactNode;
  className?: string;
  description?: React.ReactNode;
  descriptionId?: string;
  label: React.ReactNode;
  /** The row's mark, such as an icon, before its label. */
  leading?: React.ReactNode;
  /** On a phone the control goes under the label; `wide` also gives it a fixed width beside it. */
  stacked?: boolean;
  wide?: boolean;
}) {
  const stacks = stacked || wide;

  return (
    <ListRow
      className={cn(
        // Its control has an outline or a fill of its own, so no hairline is drawn over it too.
        "items-center border-t-0!",
        stacks && "flex-col items-stretch gap-y-0 pb-3 sm:flex-row sm:items-center sm:pb-0",
        className,
      )}
    >
      {leading && <ListRowLeading>{leading}</ListRowLeading>}
      <ListRowContent className={cn(stacks && "sm:py-3")}>
        <ListRowTitle>{label}</ListRowTitle>
        {description && <ListRowDescription id={descriptionId}>{description}</ListRowDescription>}
      </ListRowContent>
      <div
        className={cn(
          "flex shrink-0 items-center py-2",
          stacks && "py-0 sm:py-2",
          wide && "sm:w-75",
        )}
      >
        {children}
      </div>
    </ListRow>
  );
}

export function SwitchSettingRow({
  checked,
  description,
  disabled = false,
  label,
  leading,
  onCheckedChange,
}: {
  checked: boolean;
  description?: React.ReactNode;
  disabled?: boolean;
  label: string;
  leading?: React.ReactNode;
  onCheckedChange: (checked: boolean) => void;
}) {
  const switchId = useId();
  const labelId = useId();
  const descriptionId = useId();

  return (
    <SettingRow
      description={description}
      descriptionId={descriptionId}
      label={
        <label className={cn(!disabled && "cursor-pointer")} htmlFor={switchId} id={labelId}>
          {label}
        </label>
      }
      leading={leading && <ListRowIcon>{leading}</ListRowIcon>}
    >
      <Switch
        aria-describedby={description ? descriptionId : undefined}
        aria-labelledby={labelId}
        checked={checked}
        disabled={disabled}
        id={switchId}
        onCheckedChange={onCheckedChange}
      />
    </SettingRow>
  );
}
