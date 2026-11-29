"use client";

import { type LanguageAim, toLanguageAimBand } from "@zoonk/core/language/aims/language-aims";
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
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { SheetHeader } from "../_components/sheet-header";
import { ChoiceList } from "../onboarding/choice-list";
import { useAimWords } from "./use-aim-words";

/** `name` is how the row names its aim when the goal's own aim is a half band in it ("B1+"). */
export type AimOption = { aim: LanguageAim; detail?: string; name?: string };

export function AimName({ aim }: { aim: string }) {
  const words = useAimWords();
  const label = words.label(aim);

  return (
    <>
      <span className="font-mono">{aim}</span>
      {label && ` · ${label}`}
    </>
  );
}

/** A tap, a number key or Enter on the highlighted aim picks it; the arrow keys only move. */
export function AimChoices({
  label,
  numberKeys = true,
  onPick,
  options,
  pending,
  value,
}: {
  label: string;
  /** Off where the choices share the screen with other controls. */
  numberKeys?: boolean;
  onPick: (aim: LanguageAim) => void;
  options: readonly AimOption[];
  pending: boolean;
  /** The picked aim, as a band or as the plan names it ("B1+"). */
  value: string | null;
}) {
  const saved = toLanguageAimBand(value);
  const [highlighted, setHighlighted] = useState(saved);
  const [shownSaved, setShownSaved] = useState(saved);

  // An undo or another screen's change moves the saved aim, and the highlight follows it.
  if (shownSaved !== saved) {
    setShownSaved(saved);
    setHighlighted(saved);
  }

  return (
    <ChoiceList
      choices={options.map((option) => ({
        description: option.detail,
        label: <AimName aim={option.name ?? option.aim} />,
        value: option.aim,
      }))}
      label={label}
      numberKeys={numberKeys}
      onChange={setHighlighted}
      onPick={onPick}
      pickOnEnter
      readOnly={pending}
      value={highlighted}
    />
  );
}

/** A sheet on phones and a popover from its trigger on wider screens; picking applies and closes. */
export function AimPicker({
  children,
  onOpen,
  onPick,
  options,
  trigger,
  value,
}: {
  /** What the trigger shows; `trigger` is the element it's drawn as. */
  children: React.ReactNode;
  onOpen?: () => void;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (aim: LanguageAim) => Promise<boolean>;
  options: readonly AimOption[];
  trigger: React.ReactElement;
  value: string | null;
}) {
  const t = useExtracted();
  const isPhone = useIsMobile();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const title = t("How far do you want to go?");

  const changeOpen = (next: boolean) => {
    setOpen(next);

    if (next) {
      onOpen?.();
    }
  };

  const pick = (aim: LanguageAim) => {
    if (aim === toLanguageAimBand(value)) {
      setOpen(false);
      return;
    }

    startSaving(async () => {
      setFailed(false);
      const { data: saved } = await safeAsync(() => onPick(aim));
      setFailed(!saved);

      if (saved) {
        setOpen(false);
      }
    });
  };

  const choices = (
    <>
      <AimChoices label={title} onPick={pick} options={options} pending={isSaving} value={value} />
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
          <DrawerContent className="flex flex-col gap-3 pt-2">{choices}</DrawerContent>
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
        {choices}
      </PopoverContent>
    </Popover>
  );
}
