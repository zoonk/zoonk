"use client";

import { type DraftScreen, MAX_ALT } from "@zoonk/core/brands/lesson-drafts/draft-contract";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { getFirstSentence } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EarIcon,
  EllipsisIcon,
  LinkIcon,
  PlayIcon,
  ReplaceIcon,
  TextCursorInputIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { TextField } from "../changes/text-field";
import { fileInputProps, useTakeFiles } from "./pick-picture";

/** One thing said about a screen that isn't on it. */
function WordsDrawer({
  onClose,
  onSave,
  title,
  value,
  ...field
}: Pick<
  React.ComponentProps<typeof TextField>,
  "isLong" | "label" | "maxLength" | "placeholder" | "value"
> & { onClose: () => void; onSave: (words: string) => void; title: string }) {
  const t = useExtracted();
  const [words, setWords] = useState(value);

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <TextField {...field} onChange={setWords} value={words} />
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
  language,
  onAlt,
  onEarlier,
  onLater,
  onLink,
  onRemove,
  onRename,
  onReplace,
  onVideo,
  screen,
}: {
  hasPicture: boolean;
  language: string;
  onAlt: (alt: string) => void;
  onEarlier?: () => void;
  onLater?: () => void;
  /** Nothing for a screen that has no button of its own. */
  onLink?: () => void;
  onRemove: () => void;
  onRename: (name: string) => void;
  onReplace: (files: File[]) => void;
  onVideo: () => void;
  screen: DraftScreen;
}) {
  const t = useExtracted();
  const [isDescribing, setIsDescribing] = useState(false);
  const [isNaming, setIsNaming] = useState(false);
  // A question goes by what it asks.
  const isNamed = !("question" in screen);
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
          {isNamed && (
            <DropdownMenuItem aria-haspopup="dialog" onClick={() => setIsNaming(true)}>
              <TextCursorInputIcon aria-hidden="true" />
              {t("Rename")}
            </DropdownMenuItem>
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
        <WordsDrawer
          isLong
          label={t("What the picture shows")}
          maxLength={MAX_ALT}
          onClose={() => setIsDescribing(false)}
          onSave={onAlt}
          title={t("For people who can’t see it")}
          value={screen.alt}
        />
      )}
      {isNaming && isNamed && (
        <WordsDrawer
          label={t({
            description: "Over the short name of one screen of a lesson, such as “Make the key”.",
            message: "Name in the list of steps",
          })}
          maxLength={PAGE_LESSON_LIMITS.name}
          onClose={() => setIsNaming(false)}
          onSave={onRename}
          placeholder={getFirstSentence(toPlainLine(screen.text), language)}
          title={t("Rename")}
          value={screen.name ?? ""}
        />
      )}
    </>
  );
}
