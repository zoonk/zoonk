"use client";

import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";

/**
 * One fact about the exam as a row; what it holds opens in a sheet under the same title. `row`
 * draws the row itself, in place of the icon, title and trailing.
 */
export function ExamSheetRow({
  children,
  icon,
  row,
  title,
  trailing,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  row?: React.ReactNode;
  title: string;
  trailing?: React.ReactNode;
}) {
  return (
    <Drawer>
      <DrawerTrigger render={<ListRowButton />}>
        {row ?? (
          <>
            <ListRowLeading>
              <ListRowIcon>{icon}</ListRowIcon>
            </ListRowLeading>
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle className="font-normal">{title}</ListRowTitle>
              </ListRowContent>
              {trailing && <ListRowTrailing>{trailing}</ListRowTrailing>}
            </ListRowBody>
          </>
        )}
      </DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">{children}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
