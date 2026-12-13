"use client";

import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronsUpDownIcon } from "lucide-react";
import { useId } from "react";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "./list-group";

type SelectRowLabelProps = {
  description?: React.ReactNode;
  icon?: React.ReactNode;
  label: string;
  shown: React.ReactNode;
};

function SelectRowLabel({
  description,
  descriptionId,
  icon,
  label,
  labelId,
  shown,
}: SelectRowLabelProps & { descriptionId?: string; labelId?: string }) {
  return (
    <>
      {icon && (
        <ListRowLeading>
          <ListRowIcon>{icon}</ListRowIcon>
        </ListRowLeading>
      )}
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle id={labelId}>{label}</ListRowTitle>
          {description && <ListRowDescription id={descriptionId}>{description}</ListRowDescription>}
        </ListRowContent>
        <ListRowTrailing className="stacked:w-full justify-between gap-3 font-sans">
          <span className="min-w-0">{shown}</span>
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="edge ms-(--edge-pull) -me-(--edge-pull) size-4 shrink-0 [--glyph-blank-end:6] [--glyph-blank:6]"
          />
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

export function SelectRow({
  children,
  description,
  icon,
  label,
  onChange,
  pending = false,
  shown,
  value,
}: SelectRowLabelProps & {
  children: React.ReactNode;
  onChange: (value: string) => void;
  pending?: boolean;
  value: string;
}) {
  const labelId = useId();
  const descriptionId = useId();
  const kept = useKeptTyping({ value });

  return (
    <div
      aria-busy={pending || undefined}
      className={cn(
        LIST_ROW_INTERACTIVE_CLASS,
        "has-[select:focus-visible]:before:ring-ring/50 has-[select:focus-visible]:before:ring-[3px] has-[select:focus-visible]:before:ring-inset",
        pending && "opacity-60",
      )}
      data-slot="select-row"
    >
      <SelectRowLabel
        description={description}
        descriptionId={descriptionId}
        icon={icon}
        label={label}
        labelId={labelId}
        shown={shown}
      />
      <select
        aria-describedby={description ? descriptionId : undefined}
        aria-disabled={pending || undefined}
        aria-labelledby={labelId}
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0 aria-disabled:pointer-events-none"
        onChange={(event) => {
          if (!pending && event.target.value !== value) {
            onChange(event.target.value);
          }
        }}
        value={value}
        {...kept}
      >
        {children}
      </select>
    </div>
  );
}

export function SelectRowButton({
  icon,
  label,
  shown,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & Omit<SelectRowLabelProps, "description">) {
  return (
    <ListRowButton chevron={false} {...props}>
      <SelectRowLabel icon={icon} label={label} shown={shown} />
    </ListRowButton>
  );
}
