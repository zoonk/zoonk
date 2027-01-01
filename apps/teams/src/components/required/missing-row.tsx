"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useState } from "react";

/** How many have no record of a training, before its file goes to an inspector, whom it names. A press names them here. */
export function MissingRow({
  children,
  title,
  words,
}: {
  /** Their names, under how many they are. */
  children: React.ReactNode;
  /** The training's. */
  title: string;
  words: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <ListGroup>
        <ListRowButton onClick={() => setIsOpen(true)}>
          <ListRowContent>
            <ListRowTitle>{words}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent>{children}</DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
