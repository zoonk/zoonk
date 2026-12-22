"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { type SortableItem, SortableList } from "@zoonk/learn/_components/sortable-list";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Puts chapters or lessons in another order, by dragging or with the arrow keys. */
export function OrderDrawer({
  items,
  onClose,
  onSave,
  title,
}: {
  items: SortableItem[];
  onClose: () => void;
  onSave: (ids: string[]) => void;
  title: string;
}) {
  const t = useExtracted();
  const saved = items.map((item) => item.id);
  const [order, setOrder] = useState(saved);
  const isChanged = order.some((id, index) => id !== saved[index]);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <SortableList
            items={order.flatMap((id) => items.find((item) => item.id === id) ?? [])}
            label={title}
            onReorder={setOrder}
            renderItem={(item) => item.label}
          />
        </DrawerContent>
        <DrawerFooter>
          <EnterButton
            disabled={!isChanged}
            onClick={() => {
              onSave(order);
              onClose();
            }}
            size="lg"
          >
            {t("Save")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
