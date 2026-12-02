"use client";

import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { ListChecksIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A row with how many things Plus includes, opening a sheet that lists them (`children`). */
export function IncludedSheet({ children, count }: { children: React.ReactNode; count: number }) {
  const t = useExtracted();
  const title = t("What's included");

  return (
    <Drawer>
      <DrawerTrigger render={<ListRowButton />}>
        <ListRowLeading>
          <ListChecksIcon aria-hidden="true" />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-mono tabular-nums">{count}</ListRowTrailing>
        </ListRowBody>
      </DrawerTrigger>

      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">{children}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
