"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { getFocusAfterMenu } from "../_utils/task-focus";

/**
 * The bare "…" that ends a task's header, a bar or a line. `label` names the menu when it isn't
 * about the screen.
 */
export function TaskHeaderMenu({
  children,
  label,
  onOpenChange,
}: {
  children: React.ReactNode;
  label?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useExtracted();
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        ref={trigger}
        render={<Button className="shrink-0" edge="end" size="icon-bar" variant="ghost" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">{label ?? t("Screen options")}</span>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        finalFocus={() => getFocusAfterMenu(trigger.current)}
        className="w-64"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
