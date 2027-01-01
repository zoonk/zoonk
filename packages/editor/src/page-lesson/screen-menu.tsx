"use client";

import { type DraftScreen, MAX_ALT } from "@zoonk/core/brands/lesson-drafts/draft-contract";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EarIcon,
  EllipsisIcon,
  LinkIcon,
  PlayIcon,
  ReplaceIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { TextField } from "../changes/text-field";
import { fileInputProps, useTakeFiles } from "./pick-picture";

function AltDrawer({
  alt,
  onClose,
  onSave,
}: {
  alt: string;
  onClose: () => void;
  onSave: (alt: string) => void;
}) {
  const t = useExtracted();
  const [words, setWords] = useState(alt);

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("For people who can’t see it")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <TextField
            isLong
            label={t("What the picture shows")}
            maxLength={MAX_ALT}
            onChange={setWords}
            value={words}
          />
        </DrawerContent>
        <DrawerFooter>
          <EnterButton
            onClick={() => {
              onSave(words);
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

/** What can be done with a whole screen, and the keyboard's way to move one. */
export function ScreenMenu({
  hasPicture,
  onAlt,
  onEarlier,
  onLater,
  onLink,
  onRemove,
  onReplace,
  onVideo,
  screen,
}: {
  hasPicture: boolean;
  onAlt: (alt: string) => void;
  onEarlier?: () => void;
  onLater?: () => void;
  /** Nothing for a screen that has no button of its own. */
  onLink?: () => void;
  onRemove: () => void;
  onReplace: (files: File[]) => void;
  onVideo: () => void;
  screen: DraftScreen;
}) {
  const t = useExtracted();
  const [isDescribing, setIsDescribing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const take = useTakeFiles(onReplace);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button aria-label={t("More for this screen")} edge="end" size="icon" variant="ghost">
              <EllipsisIcon aria-hidden="true" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {hasPicture && (
            <>
              <DropdownMenuItem onClick={() => input.current?.click()}>
                <ReplaceIcon aria-hidden="true" />
                {t("Use another picture")}
              </DropdownMenuItem>
              <DropdownMenuItem aria-haspopup="dialog" onClick={() => setIsDescribing(true)}>
                <EarIcon aria-hidden="true" />
                {t("For people who can’t see it")}
              </DropdownMenuItem>
              <DropdownMenuItem aria-haspopup="dialog" onClick={onVideo}>
                <PlayIcon aria-hidden="true" />
                {t({
                  description: "A video that plays over the picture of a lesson's screen.",
                  message: "Video",
                })}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {onLink && (
            <>
              <DropdownMenuItem aria-haspopup="dialog" onClick={onLink}>
                <LinkIcon aria-hidden="true" />
                {t({
                  description: "A button on a lesson's screen that opens a page elsewhere.",
                  message: "Link",
                })}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem disabled={!onEarlier} onClick={onEarlier}>
            <ArrowLeftIcon aria-hidden="true" />
            {t("Move earlier")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!onLater} onClick={onLater}>
            <ArrowRightIcon aria-hidden="true" />
            {t("Move later")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onRemove}>
            <Trash2Icon aria-hidden="true" />
            {t({ description: "Takes a screen out of a lesson.", message: "Take it out" })}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input className="hidden" ref={input} type="file" {...fileInputProps(take)} />
      {isDescribing && screen.type === "picture" && (
        <AltDrawer alt={screen.alt} onClose={() => setIsDescribing(false)} onSave={onAlt} />
      )}
    </>
  );
}
