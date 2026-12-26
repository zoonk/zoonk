"use client";

import { Drawer, DrawerPopup } from "@zoonk/ui/components/drawer";

/** Open while it's drawn. It stays until what somebody picked is saved. */
export function CourseSheet({
  children,
  isSaving,
  onClose,
}: {
  children: React.ReactNode;
  isSaving: boolean;
  onClose: () => void;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && !isSaving && onClose()} open>
      <DrawerPopup>{children}</DrawerPopup>
    </Drawer>
  );
}
