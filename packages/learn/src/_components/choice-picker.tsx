"use client";

import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@zoonk/ui/components/popover";
import { useIsMobile } from "@zoonk/ui/hooks/use-mobile";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";
import { usePageVisit } from "../_utils/use-page-visit";
import { ChangeSaveError } from "./save-error";
import { SheetHeader } from "./sheet-header";

export function ChoicePicker<Value extends string>({
  children,
  renderChoices,
  current,
  onOpen,
  onPick,
  title,
  trigger,
}: {
  children: React.ReactNode;
  renderChoices: (input: { pending: boolean; pick: (value: Value) => void }) => React.ReactNode;
  current: Value | null;
  onOpen?: () => void;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (value: Value) => Promise<boolean>;
  title: string;
  trigger: React.ReactElement;
}) {
  const isPhone = useIsMobile();
  const [open, setOpen] = useState(false);
  const { visit, isCurrent } = usePageVisit(open);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const changeOpen = (next: boolean) => {
    setOpen(next);

    if (next) {
      onOpen?.();
    }
  };

  const pick = (value: Value) => {
    if (value === current) {
      setOpen(false);
      return;
    }

    startSaving(async () => {
      setFailed(false);
      const { data: saved } = await safeAsync(() => untilNavigation(onPick(value)));

      if (saved === LEFT || !isCurrent(visit)) {
        return;
      }

      setFailed(!saved);

      if (saved) {
        setOpen(false);
      }
    });
  };

  const body = (
    <>
      {renderChoices({ pending: isSaving, pick })}
      {failed && <ChangeSaveError />}
    </>
  );

  if (isPhone) {
    return (
      <Drawer onOpenChange={changeOpen} open={open}>
        <DrawerTrigger render={trigger}>{children}</DrawerTrigger>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-3 pt-2">{body}</DrawerContent>
        </DrawerPopup>
      </Drawer>
    );
  }

  return (
    <Popover onOpenChange={changeOpen} open={open}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent align="end" className="max-h-(--available-height) w-96 gap-3 overflow-y-auto">
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
        </PopoverHeader>
        {body}
      </PopoverContent>
    </Popover>
  );
}
