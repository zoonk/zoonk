"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useYieldMenuFocus } from "./_utils/menu-handoff";
import type * as React from "react";

/** A menu keeps the page's gutter from the screen's edge, as content does (craft S5). */
const PAGE_GUTTER = 16;

/** Inside a dynamic segment, give it a `key` that changes with the route: Base UI Menu's context goes stale across soft navigations. */
function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

/** Prefetching link items need `keepMounted`: closing the menu would otherwise unmount the link before the router reads its prefetch. */
function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  anchor,
  collisionPadding = PAGE_GUTTER,
  keepMounted,
  side = "bottom",
  sideOffset = 4,
  className,
  finalFocus,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Portal.Props, "keepMounted"> &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "collisionPadding" | "side" | "sideOffset"
  >) {
  const { finalFocus: yieldingFocus, popupRef } = useYieldMenuFocus(finalFocus);

  return (
    <MenuPrimitive.Portal keepMounted={keepMounted}>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50 outline-none"
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            "data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=inline-end]:slide-in-from-left-2 bg-popover text-popover-foreground ring-foreground/10 data-closed:animate-out data-open:animate-in z-50 max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-48 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-xl p-1 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.35)] ring-1 duration-100 outline-none ring-inset data-closed:overflow-hidden forced-colors:border",
            className,
          )}
          data-slot="dropdown-menu-content"
          finalFocus={yieldingFocus}
          ref={popupRef}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: MenuPrimitive.GroupLabel.Props & { inset?: boolean }) {
  return (
    <MenuPrimitive.GroupLabel
      className={cn("text-muted-foreground px-3 py-2.5 text-xs data-inset:pl-8", className)}
      data-inset={inset}
      data-slot="dropdown-menu-label"
      {...props}
    />
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & { inset?: boolean; variant?: "default" | "destructive" }) {
  return (
    <MenuPrimitive.Item
      className={cn(
        "group/dropdown-menu-item focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-[variant=destructive]:text-destructive-text data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive-text dark:data-[variant=destructive]:focus:bg-destructive/20 data-[variant=destructive]:*:[svg]:text-destructive-text relative flex min-h-11 cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-inset:pl-8 pointer-fine:min-h-9 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-inset={inset}
      data-slot="dropdown-menu-item"
      data-variant={variant}
      {...props}
    />
  );
}

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

function DropdownMenuRadioItem({ className, children, ...props }: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem
      className={cn(
        "focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground relative flex min-h-11 cursor-default items-center gap-2.5 rounded-lg py-2 pr-8 pl-3 text-sm outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 pointer-fine:min-h-9 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-slot="dropdown-menu-radio-item"
      {...props}
    >
      <span
        className="pointer-events-none absolute right-2 flex h-lh items-center justify-center"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator>
          <CheckIcon />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

/**
 * A setting the learner flips without leaving the menu: its state is a switch drawn at the row's
 * end, and the menu stays open so the change shows.
 */
function DropdownMenuSwitchItem({
  className,
  children,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      className={cn(
        "group/dropdown-menu-switch focus:bg-accent focus:text-accent-foreground focus:**:[svg]:text-accent-foreground relative flex min-h-11 cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 pointer-fine:min-h-9 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      closeOnClick={false}
      data-slot="dropdown-menu-switch-item"
      {...props}
    >
      {children}

      <span
        aria-hidden="true"
        className="group-data-checked/dropdown-menu-switch:bg-primary bg-foreground/15 contrast-more:bg-foreground/50 contrast-more:group-data-checked/dropdown-menu-switch:bg-primary ms-auto flex h-[18.4px] w-8 shrink-0 items-center rounded-full border border-transparent transition-colors forced-colors:group-data-checked/dropdown-menu-switch:bg-[Highlight]"
        data-slot="dropdown-menu-switch"
      >
        <span className="bg-background dark:bg-muted-foreground dark:group-data-checked/dropdown-menu-switch:bg-background block size-4 rounded-full shadow-xs transition-transform group-data-checked/dropdown-menu-switch:translate-x-[calc(100%-2px)] dark:shadow-none forced-colors:bg-[ButtonText]" />
      </span>
    </MenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      className={cn("bg-border/50 -mx-1 my-1 h-px", className)}
      data-slot="dropdown-menu-separator"
      {...props}
    />
  );
}

function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground group-focus/dropdown-menu-item:text-accent-foreground ml-auto text-xs tracking-widest",
        className,
      )}
      data-slot="dropdown-menu-shortcut"
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSwitchItem,
};
