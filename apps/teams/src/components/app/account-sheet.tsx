"use client";

import { TitledSheet } from "@zoonk/learn/_components/titled-sheet";
import { DrawerContent } from "@zoonk/ui/components/drawer";

/** What somebody changes about themselves, opened from the menu under their face. */
export function AccountSheet({
  children,
  ...sheet
}: Omit<React.ComponentProps<typeof TitledSheet>, "opensOnField">) {
  return (
    <TitledSheet {...sheet} opensOnField>
      <DrawerContent className="pt-2">{children}</DrawerContent>
    </TitledSheet>
  );
}
