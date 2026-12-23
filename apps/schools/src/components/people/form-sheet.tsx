"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { FieldGroup } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { useId } from "react";

/** A few fields about one thing, saved together. */
export function FormSheet({
  action,
  busy,
  canSave = true,
  children,
  onClose,
  onSave,
  open,
  title,
}: {
  /** The button's word: "Save", unless what it does has a name. */
  action?: string;
  busy: boolean;
  canSave?: boolean;
  children: React.ReactNode;
  onClose: () => void;
  onSave: () => void;
  open: boolean;
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();

  return (
    <Drawer onOpenChange={(next) => !next && !busy && onClose()} open={open}>
      <DrawerPopup>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <DrawerContent className="pt-2">
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();

              if (!busy && canSave) {
                onSave();
              }
            }}
          >
            <FieldGroup>{children}</FieldGroup>
          </form>
        </DrawerContent>
        <DrawerFooter>
          <Button busy={busy} disabled={!canSave} form={formId} size="lg" type="submit">
            {action ?? t("Save")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
