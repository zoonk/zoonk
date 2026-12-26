"use client";

import { useChange } from "@/lib/use-change";
import { type BoardPhotos } from "@zoonk/core/schools/day/board-photos";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { ImageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { removeBoardPhotoAction } from "./board-actions";
import { BoardTiles } from "./photo-tiles";

/** A class's photos of the board, for whoever teaches it or leads the school to look at and take out. */
export function BoardSheet({ board }: { board: BoardPhotos }) {
  const t = useExtracted();
  const { change } = useChange();
  const title = t({ description: "The classroom's chalkboard.", message: "On the board" });

  return (
    <Drawer>
      <DrawerTrigger
        render={
          <Button aria-label={title} size="icon-sm" variant="ghost">
            <ImageIcon aria-hidden="true" />
          </Button>
        }
      />
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-3">
          <BoardTiles
            board={board}
            onRemove={(name) =>
              change(() => removeBoardPhotoAction({ name, sessionId: board.sessionId }))
            }
          />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
