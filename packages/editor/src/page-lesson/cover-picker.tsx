"use client";

import { type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { COVER_ICON_LINES } from "@zoonk/core/brands/lessons/cover-icon-lines";
import { COVER_ICONS, type CoverChoice, OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-icons";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { OwnPicture } from "./own-picture";
import { useIconNames } from "./use-icon-names";

const WIDTH = 24;

function Choice({
  children,
  isPicked,
  name,
  onPick,
}: {
  children: React.ReactNode;
  isPicked: boolean;
  name: string;
  onPick: () => void;
}) {
  return (
    <button
      aria-label={name}
      aria-pressed={isPicked}
      className="press hover:bg-muted aria-pressed:bg-muted aria-pressed:ring-foreground focus-visible:ring-ring flex h-13 items-center justify-center rounded-xl outline-none focus-visible:ring-3 aria-pressed:ring-2"
      onClick={onPick}
      type="button"
    >
      {children}
    </button>
  );
}

/** One press picks a cover and closes it. */
export function CoverPicker({
  current,
  onClose,
  onPick,
  photo,
}: {
  current: CoverChoice | null;
  onClose: () => void;
  onPick: (cover: CoverChoice) => void;
  /** The lesson's own, when it opens on one. */
  photo: CoverPicture | null;
}) {
  const t = useExtracted();
  const names = useIconNames();
  const popup = useRef<HTMLDivElement>(null);
  const findPicked = () => popup.current?.querySelector<HTMLElement>("[aria-pressed=true]");

  function pick(cover: CoverChoice) {
    onPick(cover);
    onClose();
  }

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup
        className="sm:max-w-xl"
        initialFocus={() => findPicked() ?? popup.current ?? true}
        ref={popup}
      >
        <SheetHeader>
          <DrawerTitle>{t("Pick a cover")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
            {photo && (
              <Choice
                isPicked={current === OWN_PICTURE}
                name={t("The lesson’s first picture")}
                onPick={() => pick(OWN_PICTURE)}
              >
                <OwnPicture className="h-full rounded-xl border-0" picture={photo} />
              </Choice>
            )}
            {COVER_ICONS.map((icon) => (
              <Choice
                isPicked={current === icon}
                key={icon}
                name={names[icon]}
                onPick={() => pick(icon)}
              >
                <LessonCoverPicture
                  className="size-6"
                  cover={{ icon: COVER_ICON_LINES[icon], picture: null }}
                  width={WIDTH}
                />
              </Choice>
            ))}
          </div>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
