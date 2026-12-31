"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { type PictureKind } from "../look/kind-stickers";
import { KindPicture } from "../look/picture";

/** Something of a plan opened over it: its picture and its name, and then what it says. */
export function PlanSheet({
  art,
  children,
  foot,
  kind,
  line,
  onClose,
  title,
}: {
  /** In the picture's place, such as faces. */
  art?: React.ReactNode;
  children: React.ReactNode;
  foot?: React.ReactNode;
  kind?: PictureKind;
  line?: React.ReactNode;
  onClose: () => void;
  title: React.ReactNode;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <div className="flex items-center gap-3">
            {art ?? (kind && <KindPicture className="size-12" kind={kind} size={48} />)}
            <span className="flex min-w-0 flex-col">
              <DrawerTitle>{title}</DrawerTitle>
              {line && <span className="text-muted-foreground text-sm tabular-nums">{line}</span>}
            </span>
          </div>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-3 pb-4">{children}</DrawerContent>
        {foot && <DrawerFooter>{foot}</DrawerFooter>}
      </DrawerPopup>
    </Drawer>
  );
}
