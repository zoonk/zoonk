"use client";

import { Button } from "@zoonk/ui/components/button";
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
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { usePageVisit } from "../_utils/use-page-visit";
import { ChangeSaveError } from "./save-error";
import { SheetHeader } from "./sheet-header";

export function ChoicePicker<Value extends string>({
  label,
  renderChoices,
  current,
  onPick,
  title,
}: {
  /** What the choice sets, named by the button that opens it. */
  label: string;
  renderChoices: (input: { pending: boolean; pick: (value: Value) => void }) => React.ReactNode;
  current: Value | null;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (value: Value) => Promise<boolean>;
  title: string;
}) {
  const t = useExtracted();
  const isPhone = useIsMobile();
  const [open, setOpen] = useState(false);
  const { visit, isCurrent } = usePageVisit(open);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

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

  const trigger = (
    <Button
      aria-label={t("Edit {field}", { field: label })}
      className="text-muted-foreground -my-2 shrink-0"
      edge="end"
      size="icon"
      variant="ghost"
    >
      <ChevronDownIcon aria-hidden="true" />
    </Button>
  );

  const body = (
    <>
      {renderChoices({ pending: isSaving, pick })}
      {failed && <ChangeSaveError />}
    </>
  );

  if (isPhone) {
    return (
      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerTrigger render={trigger} />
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
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger render={trigger} />
      <PopoverContent align="end" className="max-h-(--available-height) w-96 gap-3 overflow-y-auto">
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
        </PopoverHeader>
        {body}
      </PopoverContent>
    </Popover>
  );
}
