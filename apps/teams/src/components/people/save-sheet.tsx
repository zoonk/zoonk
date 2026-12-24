"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

/** A sheet with ticks in it and one button that saves them. It isn't a form, so a sheet opened from it saves alone. */
export function SaveSheet({
  busy,
  children,
  className,
  description,
  disabled,
  onClose,
  onSave,
  title,
}: {
  busy: boolean;
  children: React.ReactNode;
  className?: string;
  /** What saving does to whoever it's about. */
  description: string;
  disabled: boolean;
  onClose: () => void;
  onSave: () => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
      open
    >
      <DrawerPopup className={className}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{description}</DrawerDescription>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2">{children}</DrawerContent>
        <DrawerFooter>
          <Button busy={busy} disabled={disabled} onClick={onSave} size="lg">
            {t("Save")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
