"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { cn } from "@zoonk/ui/lib/utils";
import { Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { RefusedNote, useIsRefused } from "./refused-note";

function RemoveMenu({ isBusy, onRemove }: { isBusy: boolean; onRemove: () => void }) {
  const t = useExtracted();

  return (
    <div className="-my-2 flex shrink-0 items-center self-start">
      <TaskHeaderMenu>
        <DropdownMenuItem disabled={isBusy} onClick={onRemove} variant="destructive">
          <Trash2Icon aria-hidden="true" />
          {t({
            description: "[page-content] Takes something off somebody's own page.",
            id: "removePageContent",
            message: "Remove",
          })}
        </DropdownMenuItem>
      </TaskHeaderMenu>
    </div>
  );
}

/** What one thing on the page holds, in one sheet that Enter or Save closes. "…" removes it. */
export function EditSheet({
  children,
  detail,
  isBusy,
  isReady,
  onClose,
  onRemove,
  onSave,
  saveLabel,
  startsTyping = true,
  title,
}: {
  children: React.ReactNode;
  /** What's known of it that can't be changed here, such as the level they passed. */
  detail?: string;
  isBusy: boolean;
  /** Whether what's typed is enough to save. */
  isReady: boolean;
  onClose: () => void;
  onRemove?: () => void;
  onSave: () => void;
  saveLabel?: string;
  /** False for one opened to look first, so a phone keeps its keyboard away. */
  startsTyping?: boolean;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && !isBusy && onClose()} open>
      <DrawerPopup className="max-h-[92dvh]" opensOnField={startsTyping}>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();

            if (isReady && !isBusy) {
              onSave();
            }
          }}
        >
          <SheetHeader>
            <div className="flex items-center justify-between gap-2">
              <DrawerTitle>{title}</DrawerTitle>
              {onRemove && <RemoveMenu isBusy={isBusy} onRemove={onRemove} />}
            </div>
            {detail && <DrawerDescription>{detail}</DrawerDescription>}
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-6 pt-2">{children}</DrawerContent>
          <DrawerFooter>
            <Button busy={isBusy} disabled={!isReady} size="lg" type="submit">
              {saveLabel ?? t("Save")}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerPopup>
    </Drawer>
  );
}

/** What a control takes from its field: its name, and whether what it says can't be saved. */
type Control = { "aria-describedby"?: string; "aria-invalid"?: true; id: string };

/** `value`: the words in it, which are marked here when they can't go on a public page. */
export function LabeledField({
  children,
  className,
  isInvalid = false,
  label,
  value,
}: {
  children: (control: Control) => React.ReactNode;
  className?: string;
  isInvalid?: boolean;
  label: string;
  value?: string | null;
}) {
  const id = useId();
  const note = useId();
  const isRefused = useIsRefused(value);

  return (
    <Field className={cn("gap-2", className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({
        "aria-describedby": isRefused ? note : undefined,
        "aria-invalid": isRefused || isInvalid || undefined,
        id,
      })}
      {isRefused && (
        // It fits between two fields, so the ones under it stay where they are.
        <RefusedNote className="-mt-1 -mb-5" id={note} />
      )}
    </Field>
  );
}
