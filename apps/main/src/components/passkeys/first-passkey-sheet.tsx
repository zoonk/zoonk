"use client";

import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { FirstPasskey, type PasskeyStepParts } from "./first-passkey";

function SheetTitle({ children }: { children: React.ReactNode }) {
  return <DrawerTitle className="text-title">{children}</DrawerTitle>;
}

function SheetContent({ children }: { children: React.ReactNode }) {
  return <DrawerContent className="flex flex-col gap-6 pt-6">{children}</DrawerContent>;
}

const SHEET_PARTS: PasskeyStepParts = {
  Actions: DrawerFooter,
  Content: SheetContent,
  Title: SheetTitle,
};

/** The same steps over the settings page, which stays where it was. */
export function FirstPasskeySheet({
  onClose,
  person,
}: {
  onClose: () => void;
  person: React.ComponentProps<typeof FirstPasskey>["person"];
}) {
  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <DrawerPopup>
        <FirstPasskey onAdded={onClose} onCancel={onClose} parts={SHEET_PARTS} person={person} />
      </DrawerPopup>
    </Drawer>
  );
}
