"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type StartAttachment } from "./material-goal";

/**
 * A pasted text, read whole. It goes back in the box only while the words can still take all of
 * it: a part of it would read as the whole.
 */
export function PastedTextSheet({
  fits,
  item,
  onClose,
  onPutBack,
  onRemove,
}: {
  fits: boolean;
  item: StartAttachment | null;
  onClose: () => void;
  onPutBack: (item: StartAttachment) => void;
  onRemove: (id: string) => void;
}) {
  const t = useExtracted();
  const tMaterial = useExtracted("material");
  // The text stays while the sheet closes, instead of emptying under the learner's eyes.
  const [shown, setShown] = useState(item);

  if (item && item !== shown) {
    setShown(item);
  }

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open={item !== null}>
      <DrawerPopup opensOnField={false}>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{t("Your text")}</DrawerTitle>
        </DrawerHeader>

        <DrawerContent className="flex flex-col gap-3 text-base leading-6 wrap-break-word whitespace-pre-wrap">
          {Array.from(shown?.text?.matchAll(/[^\r\n]+/gu) ?? [], (note) => (
            <p key={note.index}>{note[0]}</p>
          ))}
        </DrawerContent>

        <DrawerFooter>
          <Button
            onClick={() => item && onRemove(item.id)}
            size="lg"
            type="button"
            variant="outline"
          >
            {tMaterial({
              description:
                "[material] On the sheet that shows a pasted text: takes it out of the goal's material.",
              message: "Remove",
            })}
          </Button>

          {fits && (
            <Button onClick={() => item && onPutBack(item)} size="lg" type="button">
              {t("Put back in the box")}
            </Button>
          )}
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
