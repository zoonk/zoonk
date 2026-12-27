"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

/** A few fields about one thing and what saves them. It stays open while they're on their way. */
export function FormSheet({
  action,
  beside,
  busy,
  canSave = true,
  children,
  onClose,
  onSubmit,
  open = true,
  title,
}: {
  /** "Save" when it's left out, and null where what's typed goes by itself. */
  action?: string | null;
  /** Another way to end it, before the button that saves. */
  beside?: React.ReactNode;
  busy: boolean;
  canSave?: boolean;
  children: React.ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  open?: boolean;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(next) => !next && !busy && onClose()} open={open}>
      <DrawerPopup>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();

            if (action !== null && canSave && !busy) {
              onSubmit();
            }
          }}
        >
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2">
            <fieldset
              className="flex min-w-0 flex-col gap-6"
              // A field that sends by itself holds itself, and keeps its cursor.
              disabled={busy && action !== null}
            >
              {children}
            </fieldset>
          </DrawerContent>
          {action !== null && (
            <DrawerFooter>
              {beside}
              <EnterButton busy={busy} disabled={!canSave} size="lg" type="submit">
                {action ?? t("Save")}
              </EnterButton>
            </DrawerFooter>
          )}
        </form>
      </DrawerPopup>
    </Drawer>
  );
}
