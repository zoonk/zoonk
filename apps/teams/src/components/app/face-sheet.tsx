"use client";

import { MyFace } from "@/components/look/my-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

export function FaceSheet({
  onClose,
  ...mine
}: Pick<React.ComponentProps<typeof MyFace>, "account" | "company"> & { onClose: () => void }) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Names a set of small pictures for a screen reader. Somebody picks which one their team sees beside their name.",
              message: "Your picture",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <MyFace {...mine} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
