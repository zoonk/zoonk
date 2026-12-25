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
  description,
  descriptionId,
  label,
  leading,
}: {
  children: React.ReactNode;
  description?: React.ReactNode;
  descriptionId?: string;
  label: React.ReactNode;
  /** The row's mark, such as an icon, before its label. */
  leading?: React.ReactNode;
}) {
  return (
    // Its control has an outline or a fill of its own, so no hairline is drawn over it too.
    <ListRow className="items-center border-t-0!">
      {leading && <ListRowLeading>{leading}</ListRowLeading>}
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
        {description && <ListRowDescription id={descriptionId}>{description}</ListRowDescription>}
      </ListRowContent>
      <div className="flex shrink-0 items-center py-2">{children}</div>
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
