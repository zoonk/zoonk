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
import { createContext, use, useState, useTransition } from "react";
import { ChangeSaveError } from "./save-error";
import { SheetHeader } from "./sheet-header";

type ChoicePick = { pending: boolean; pick: (value: string) => void };

const ChoicePickContext = createContext<ChoicePick | null>(null);

/** Inside `ChoicePicker`'s `choices`: what a pick calls, and whether one is saving. */
export function useChoicePick(): ChoicePick {
  const value = use(ChoicePickContext);

  if (!value) {
    throw new Error("useChoicePick must be used within ChoicePicker");
  }

  return value;
}

/**
 * One setting's choices over the screen it's set on: a sheet on phones and a popover from its
 * trigger on wider screens. Picking saves and closes; picking what's already set only closes.
 */
export function ChoicePicker<Value extends string>({
  children,
  choices,
  current,
  onOpen,
  onPick,
  title,
  trigger,
}: {
  /** What the trigger shows; `trigger` is the element it's drawn as. */
  children: React.ReactNode;
  /** The choices, which pick through `useChoicePick`. */
  choices: React.ReactNode;
  current: Value | null;
  onOpen?: () => void;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (value: Value) => Promise<boolean>;
  title: string;
  trigger: React.ReactElement;
}) {
  const isPhone = useIsMobile();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const changeOpen = (next: boolean) => {
    setOpen(next);

    if (next) {
      onOpen?.();
    }
  };

  const pick = (value: string) => {
    if (value === current) {
      setOpen(false);
      return;
    }

    startSaving(async () => {
      setFailed(false);
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `choices` calls `pick`, with one of its own values.
      const { data: saved } = await safeAsync(() => onPick(value as Value));
      setFailed(!saved);

      if (saved) {
        setOpen(false);
      }
    });
  };

  const body = (
    <ChoicePickContext value={{ pending: isSaving, pick }}>
      {choices}
      {failed && <ChangeSaveError />}
    </ChoicePickContext>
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
      <PopoverContent align="end" className="w-96 gap-3">
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
        </PopoverHeader>
        {body}
      </PopoverContent>
    </Popover>
  );
}
