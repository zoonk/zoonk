"use client";

import { ValueRow } from "@/components/settings/value-row";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** How long we keep what a company has, each with its days. */
export function KeptRow({ children }: { children: React.ReactNode }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const title = t("How long we keep it");

  return (
    <>
      <ValueRow icon={ClockIcon} name={title} open={{ onClick: () => setOpen(true) }} />
      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pb-6">{children}</DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
