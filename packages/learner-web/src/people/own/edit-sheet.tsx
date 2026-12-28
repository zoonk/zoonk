"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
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

function RemoveMenu({ isBusy, onRemove }: { isBusy: boolean; onRemove: () => void }) {
  const t = useExtracted();

  return (
    <div className="-my-2 flex shrink-0 items-center self-start">
      <TaskHeaderMenu>
        <DropdownMenuItem disabled={isBusy} onClick={onRemove} variant="destructive">
          <Trash2Icon aria-hidden="true" />
          {t("Remove")}
        </DropdownMenuItem>
      </TaskHeaderMenu>
    </div>
  );
}

/** What one thing on the page holds, in one sheet that Enter or Save closes. "…" removes it. */
export function EditSheet({
  children,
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
      <DrawerPopup className="max-h-[92dvh]" initialFocus={startsTyping ? undefined : false}>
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
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-5 pt-2">{children}</DrawerContent>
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

export function LabeledField({
  children,
  className,
  label,
}: {
  children: (id: string) => React.ReactNode;
  className?: string;
  label: string;
}) {
  const id = useId();

  return (
    <Field className={cn("gap-2", className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children(id)}
    </Field>
  );
}
