"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { FirstPasskey } from "./first-passkey";

function SheetTitle({ children }: { children: React.ReactNode }) {
  return <DrawerTitle className="text-title">{children}</DrawerTitle>;
}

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
        <DrawerContent className="py-6">
          <FirstPasskey onAdded={onClose} onCancel={onClose} person={person} title={SheetTitle} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
