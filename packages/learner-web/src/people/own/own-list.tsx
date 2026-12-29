"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { type LucideIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The first of something, in the shape it takes once it's there. */
export function AddTile({
  icon: Icon,
  title,
  ...props
}: Omit<React.ComponentProps<"button">, "children" | "className" | "type"> & {
  icon: LucideIcon;
  title: string;
}) {
  return (
    <button
      className="group press focus-visible:ring-ring/50 flex w-full items-center gap-4 rounded-xl text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px] sm:gap-5"
      type="button"
      {...props}
    >
      <span className="border-input text-muted-foreground group-hover:bg-muted/50 flex size-12 shrink-0 items-center justify-center rounded-[22%] border border-dashed transition-colors sm:size-14">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="flex-1 text-base font-semibold tracking-tight sm:text-lg">{title}</span>
      {Icon !== PlusIcon && <RowPlus />}
    </button>
  );
}

export function AddRow({
  children,
  ...props
}: Omit<React.ComponentProps<typeof ListRowButton>, "chevron">) {
  return (
    <ListRowButton chevron={false} {...props}>
      <ListRowLeading className="text-muted-foreground w-5">
        <PlusIcon aria-hidden="true" className="size-4" />
      </ListRowLeading>
      <ListRowContent className="py-3">
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** What the switches under it decide. */
export function OnYourPage() {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground self-end text-xs font-medium">
      {t({
        description: "A switch: whether others see this on somebody's page.",
        message: "On your page",
      })}
    </span>
  );
}

/** The part of a row that opens it, beside its switch. */
export const ROW_BUTTON_CLASS =
  "press focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px]";
