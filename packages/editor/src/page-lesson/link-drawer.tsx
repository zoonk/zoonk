"use client";

import { toActionUrl } from "@zoonk/core/brands/lesson-drafts/action-address";
import { type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { FieldError } from "@zoonk/ui/components/field";
import { ArrowUpRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TextField } from "../changes/text-field";
import { AddressField } from "./end-screen";
import { type Tell } from "./use-problems";
import { useProblemWords } from "./use-screen-words";

export type ScreenLink = ScreenOf<"picture">["link"];

const NO_LINK = { label: "", url: "" };

/** A button on a screen that opens the exact place it's about. */
export function LinkDrawer({
  link,
  onClose,
  onSave,
}: {
  link: ScreenLink;
  onClose: () => void;
  onSave: (link: ScreenLink) => void;
}) {
  const t = useExtracted();
  const toWords = useProblemWords();
  const [written, setWritten] = useState(link ?? NO_LINK);
  const [isAsked, setIsAsked] = useState(false);
  const { label, url } = written;
  const hasWords = label.trim() !== "";
  const hasAddress = toActionUrl(url) !== null;

  function close(next: ScreenLink) {
    onSave(next);
    onClose();
  }

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "A button on a lesson's screen that opens a page elsewhere.",
              message: "Link",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">
          <TextField
            label={t({
              description: "Over the words of the button a lesson ends with.",
              id: "lessonButton",
              message: "Button",
            })}
            maxLength={PAGE_LESSON_LIMITS.buttonWords}
            onChange={(value) => setWritten({ ...written, label: value })}
            placeholder={t({
              description: "Example of a button in a lesson that opens the keys of an account.",
              message: "Open your keys",
            })}
            problem={isAsked && !hasWords ? toWords("fillIn") : undefined}
            value={label}
          />
          <AddressField
            onChange={(value) => setWritten({ ...written, url: value })}
            problem={isAsked && !hasAddress ? toWords("notAddress") : undefined}
            value={url}
          />
        </DrawerContent>
        <DrawerFooter>
          <EnterButton
            onClick={() => {
              if (hasWords && hasAddress) {
                close(written);
              } else {
                setIsAsked(true);
              }
            }}
            size="lg"
          >
            {t("Save")}
          </EnterButton>
          {link && (
            <Button onClick={() => close(null)} size="lg" variant="outline">
              {t({ description: "Takes a screen out of a lesson.", message: "Take it out" })}
            </Button>
          )}
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** As readers get it, and a press changes it. */
export function LinkButton({
  link,
  onOpen,
  tell,
}: {
  link: NonNullable<ScreenLink>;
  onOpen: () => void;
  tell: Tell;
}) {
  const problem = tell("link") ?? tell("link.label") ?? tell("link.url");

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button aria-haspopup="dialog" onClick={onOpen} size="lg" variant="outline">
        {link.label}
        <ArrowUpRightIcon aria-hidden="true" data-icon="inline-end" />
      </Button>
      {problem && <FieldError>{problem}</FieldError>}
    </div>
  );
}
