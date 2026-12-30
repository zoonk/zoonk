"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Adds one more, or the first. */
export function AddButton(
  props: Omit<React.ComponentProps<typeof Button>, "className" | "icon" | "variant">,
) {
  return (
    <Button
      className="self-start"
      icon={<PlusIcon aria-hidden="true" />}
      variant="outline"
      {...props}
    />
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
