"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { useEffect, useRef } from "react";
import { getFocusAfterMenu } from "../_utils/task-focus";
import { TaskHeaderMenuButton } from "./task-header-menu-button";

/** The press that brought a menu's code: a key goes on to its first item, a pointer doesn't. */
export type MenuPress = "key" | "pointer";

/**
 * The bare "…" that ends a task's header, a bar or a line. `label` names the menu when it isn't
 * about the screen, and `opensWith` opens it for a press made before it was here.
 */
export function TaskHeaderMenu({
  children,
  label,
  onOpenChange,
  opensWith,
}: {
  children: React.ReactNode;
  label?: string;
  onOpenChange?: (open: boolean) => void;
  opensWith?: MenuPress;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const isPressed = useRef(false);

  useEffect(() => {
    // Base UI goes to the first item only for a press of its own trigger, never for `defaultOpen`.
    if (opensWith === "key" && !isPressed.current) {
      isPressed.current = true;
      trigger.current?.click();
    }
  }, [opensWith]);

  return (
    <DropdownMenu defaultOpen={opensWith === "pointer"} onOpenChange={onOpenChange}>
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
