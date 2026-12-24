"use client";

import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogDescription,
  CommandDialogTitle,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandKeyHints,
} from "@zoonk/ui/components/command";
import { useExtracted } from "next-intl";

type PaletteGroup<Item> = { items: readonly Item[]; label: string };

/** The window ⌘K opens: one field over a list, with what `useCommandPaletteSearch` keeps. */
export function PaletteDialog<Item>({
  children,
  description,
  finalFocus,
  isOpen,
  itemToStringValue,
  items,
  keepHighlight,
  label,
  onClose,
  onItemHighlighted,
  onValueChange,
  placeholder,
  value,
}: {
  children: React.ReactNode;
  /** For screen readers, as the label. */
  description: string;
  finalFocus: React.ComponentProps<typeof CommandDialog>["finalFocus"];
  isOpen: boolean;
  itemToStringValue: (item: Item) => string;
  items: readonly PaletteGroup<Item>[];
  keepHighlight?: boolean;
  label: string;
  onClose: () => void;
  onItemHighlighted?: (item: Item | undefined, details: { index: number }) => void;
  onValueChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  const t = useExtracted();

  return (
    <CommandDialog
      finalFocus={finalFocus}
      onOpenChange={(next) => !next && onClose()}
      open={isOpen}
    >
      <CommandDialogTitle>{label}</CommandDialogTitle>
      <CommandDialogDescription>{description}</CommandDialogDescription>
      <Command
        autoHighlight="always"
        inline
        itemToStringValue={itemToStringValue}
        items={items}
        keepHighlight={keepHighlight}
        mode="none"
        onItemHighlighted={onItemHighlighted}
        onValueChange={onValueChange}
        open
        value={value}
      >
        <CommandInput aria-label={label} cancelLabel={t("Cancel")} placeholder={placeholder} />
        {children}
      </Command>
      <CommandKeyHints close={t("close")} move={t("move")} open={t("open")} />
    </CommandDialog>
  );
}

/** One kind of row under its name. The collection keeps the arrow keys in the order on screen. */
export function PaletteGroupRows<Item>({
  children,
  items,
  label,
}: PaletteGroup<Item> & { children: (item: Item) => React.ReactNode }) {
  return (
    <CommandGroup items={items}>
      <CommandGroupLabel>{label}</CommandGroupLabel>
      <CommandCollection>{children}</CommandCollection>
    </CommandGroup>
  );
}
