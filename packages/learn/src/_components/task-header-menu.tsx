"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { useRef } from "react";
import { getFocusAfterMenu } from "../_utils/task-focus";
import { TaskHeaderMenuButton } from "./task-header-menu-button";

/**
 * The bare "…" that ends a task's header, a bar or a line. `label` names the menu when it isn't
 * about the screen.
 */
export function TaskHeaderMenu({
  children,
  defaultOpen,
  label,
  onOpenChange,
}: {
  children: React.ReactNode;
  defaultOpen?: boolean;
  label?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <DropdownMenu defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger ref={trigger} render={<TaskHeaderMenuButton label={label} />} />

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
