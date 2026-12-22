"use client";

import {
  Autocomplete,
  type AutocompleteCollectionProps,
  type AutocompleteGroupLabelProps,
  type AutocompleteGroupProps,
  type AutocompleteInputProps,
  type AutocompleteItemProps,
  type AutocompleteListProps,
} from "@base-ui/react/autocomplete";
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPopup,
  DialogPortal,
  DialogTitle,
  DialogViewport,
} from "@zoonk/ui/components/dialog";
import { Kbd } from "@zoonk/ui/components/kbd";
import {
  ScrollAreaContent,
  ScrollAreaRoot,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@zoonk/ui/components/scroll-area";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, SearchIcon } from "lucide-react";
import { useRef } from "react";
import type * as React from "react";

const Command = Autocomplete.Root;
const CommandOption = Autocomplete.Item;

/**
 * `suggestionsFirst` is for a list whose rows are the likely answer: on touch screens the popup
 * takes focus instead of the search field, so the keyboard doesn't cover them. Its `CommandInput`
 * then needs `autoFocus={false}`.
 */
function CommandDialog({
  children,
  className,
  finalFocus,
  suggestionsFirst,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  className?: string;
  children: React.ReactNode;
  finalFocus?: React.ComponentProps<typeof DialogPopup>["finalFocus"];
  suggestionsFirst?: boolean;
}) {
  const popupRef = useRef<HTMLDivElement>(null);

  return (
    <Dialog {...props}>
      {/* The sheets' keyboard measure, so the list ends where an on-screen keyboard starts and its last rows can scroll into view. */}
      <DrawerPrimitive.VirtualKeyboardProvider>
        <DialogPortal>
          <DialogOverlay />
          <DialogViewport className="flex items-start justify-center pb-(--drawer-keyboard-inset) sm:px-4 sm:pt-[12vh] sm:pb-[calc(var(--drawer-keyboard-inset,0px)+1rem)]">
            <DialogPopup
              finalFocus={finalFocus}
              initialFocus={
                suggestionsFirst
                  ? () => globalThis.matchMedia("(pointer: fine)").matches || popupRef.current
                  : undefined
              }
              ref={popupRef}
              className={cn(
                "flex h-full w-full flex-col overflow-hidden pt-[env(safe-area-inset-top)]",
                "sm:bg-popover sm:text-popover-foreground sm:ring-input sm:max-w-column sm:h-auto sm:max-h-full sm:rounded-xl sm:pt-0 sm:ring-1 sm:ring-inset sm:forced-colors:border",
                "sm:dark:ring-foreground/20",
                className,
              )}
            >
              {children}
            </DialogPopup>
          </DialogViewport>
        </DialogPortal>
      </DrawerPrimitive.VirtualKeyboardProvider>
    </Dialog>
  );
}

function CommandDialogTitle({ className, ...props }: React.ComponentProps<typeof DialogTitle>) {
  return <DialogTitle className={cn("sr-only", className)} {...props} />;
}

function CommandDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescription>) {
  return <DialogDescription className={cn("sr-only", className)} {...props} />;
}

/**
 * The search field over a list: its glass, the field's ring and the text, at every width. Its text
 * stays 16px on phones so iOS Safari doesn't zoom in. `className` is the field's box, and `children`
 * sit at its end.
 */
function CommandSearchField({
  children,
  className,
  ...props
}: Omit<AutocompleteInputProps, "children"> & { children?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "border-input bg-background has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-ring/50 flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg border px-3 transition-colors has-[input:focus-visible]:ring-[3px]",
        className,
      )}
      data-slot="command-search-field"
    >
      <SearchIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      <Autocomplete.Input
        className="placeholder:text-muted-foreground sm:text-reading h-full min-w-0 flex-1 bg-transparent text-base outline-none disabled:cursor-not-allowed disabled:opacity-50"
        data-slot="command-input"
        {...props}
      />
      {children}
    </div>
  );
}

/**
 * The palette's field. `cancelLabel` closes the palette: the word after the field on a phone, and
 * from `sm` the field's "Esc" keycap as a button, where the field fills the palette's top edge.
 */
function CommandInput({
  cancelLabel,
  ...props
}: Omit<AutocompleteInputProps, "children" | "className"> & { cancelLabel: string }) {
  return (
    <div
      className="flex items-center gap-3 px-4 pt-2.5 pb-2 sm:border-b sm:p-0"
      data-slot="command-input-wrapper"
    >
      <CommandSearchField
        autoFocus
        className="sm:h-13 sm:gap-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:px-5 sm:-outline-offset-2 sm:has-[input:focus-visible]:ring-0"
        {...props}
      >
        <DialogClose
          aria-keyshortcuts="Escape"
          className="hit-area focus-visible:ring-ring/50 hover:[&>kbd]:text-foreground hover:[&>kbd]:ring-foreground/25 relative hidden shrink-0 rounded-sm outline-none focus-visible:ring-[3px] sm:inline-flex"
        >
          <span className="sr-only">{cancelLabel}</span>
          <Kbd>Esc</Kbd>
        </DialogClose>
      </CommandSearchField>

      <DialogClose className="hit-area focus-visible:ring-ring/50 relative min-h-11 shrink-0 rounded-md text-sm font-medium outline-none focus-visible:ring-[3px] sm:hidden">
        {cancelLabel}
      </DialogClose>
    </div>
  );
}

/** `after` scrolls with the list, outside it, for what isn't an option: a loading or failed state. */
function CommandList({
  after,
  children,
  className,
  ...props
}: Omit<AutocompleteListProps, "render"> & { after?: React.ReactNode }) {
  return (
    <ScrollAreaRoot
      className="flex min-h-0 flex-1 flex-col sm:flex-initial"
      data-slot="command-scroll-area"
    >
      <ScrollAreaViewport className="sm:max-h-[min(60vh,28rem)]">
        <ScrollAreaContent style={{ minWidth: 0 }}>
          <Autocomplete.List
            className={cn(
              "flex flex-col px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] outline-none sm:gap-1 sm:p-1.5",
              className,
            )}
            data-slot="command-list"
            {...props}
          >
            {children}
          </Autocomplete.List>
          {after}
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar>
        <ScrollAreaThumb />
      </ScrollAreaScrollbar>
    </ScrollAreaRoot>
  );
}

function CommandGroup({ className, ...props }: AutocompleteGroupProps) {
  return (
    <Autocomplete.Group
      className={cn("text-foreground w-full max-w-full min-w-0 sm:p-1", className)}
      data-slot="command-group"
      {...props}
    />
  );
}

/** The sidebar's group label (`SidebarSection`), since both list the same places. */
const COMMAND_GROUP_LABEL_CLASS =
  "text-faint pt-3.5 pb-1.5 text-xs leading-4 font-medium sm:px-2.5 sm:pt-2 sm:pb-1";

function CommandGroupLabel({ className, ...props }: AutocompleteGroupLabelProps) {
  return (
    <Autocomplete.GroupLabel
      className={cn(COMMAND_GROUP_LABEL_CLASS, className)}
      data-slot="command-group-label"
      {...props}
    />
  );
}

function CommandCollection({ ...props }: AutocompleteCollectionProps) {
  return <Autocomplete.Collection {...props} />;
}

function CommandItem({ className, ...props }: AutocompleteItemProps) {
  return (
    <CommandOption
      className={cn(
        "group/command-item relative flex min-h-11 w-full max-w-full min-w-0 cursor-default items-center gap-3 overflow-hidden py-2 text-sm outline-none select-none max-sm:outline-offset-4 sm:rounded-lg sm:px-2.5",
        "sm:data-highlighted:bg-muted data-highlighted:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50",
        "pointer-fine:data-highlighted:after:ring-input pointer-fine:data-highlighted:after:text-muted-foreground pointer-fine:data-highlighted:after:text-2xs max-sm:after:hidden pointer-fine:data-highlighted:after:ml-auto pointer-fine:data-highlighted:after:rounded-sm pointer-fine:data-highlighted:after:px-1 pointer-fine:data-highlighted:after:font-mono pointer-fine:data-highlighted:after:ring-1 pointer-fine:data-highlighted:after:content-['⏎']",
        "[&>svg]:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-slot="command-item"
      {...props}
    />
  );
}

/** The keys every palette answers, in its footer. The app passes the words in its own language. */
function CommandKeyHints({ close, move, open }: { close: string; move: string; open: string }) {
  return (
    <div
      aria-hidden="true"
      className="text-faint text-2xs hidden h-9 shrink-0 items-center gap-3.5 border-t px-5 sm:pointer-fine:flex [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1"
      data-slot="command-footer"
    >
      <span>
        <Kbd>
          <ArrowUpIcon />
        </Kbd>
        <Kbd>
          <ArrowDownIcon />
        </Kbd>
        {move}
      </span>
      <span>
        <Kbd>⏎</Kbd>
        {open}
      </span>
      <span>
        <Kbd>Esc</Kbd>
        {close}
      </span>
    </div>
  );
}

export {
  COMMAND_GROUP_LABEL_CLASS,
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogDescription,
  CommandDialogTitle,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandKeyHints,
  CommandList,
  CommandOption,
  CommandSearchField,
};
