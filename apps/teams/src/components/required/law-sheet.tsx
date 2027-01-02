"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

/** What it holds is drawn on the server, so no browser downloads the laws to open one. */
export function LawSheet({ children, title }: { children: React.ReactNode; title: string }) {
  const t = useExtracted();

  return (
    <Drawer>
      <DrawerTrigger className="soft-link flex min-h-11 cursor-pointer items-center text-sm font-medium">
        {t({
          description:
            "On a card with four short facts of a law on training. Opens everything the law says of it, for whoever wants to check.",
          message: "All it asks",
        })}
      </DrawerTrigger>
      <DrawerPopup className="sm:max-w-2xl">
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent>{children}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
