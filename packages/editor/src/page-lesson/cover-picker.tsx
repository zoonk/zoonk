"use client";

import { type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { type NamedDrawing } from "@zoonk/core/brands/lessons/cover-drawing-files";
import { type CoverChoice, OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-drawings";
import { ListLoadError } from "@zoonk/learn/_components/list-load-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { OwnPicture } from "./own-picture";
import { type CoverDrawings } from "./use-cover-drawings";
import { useDrawingNames } from "./use-drawing-names";

const DRAWING_WIDTH = 52;
const WAITING = Array.from({ length: 30 }, (_, index) => index);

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
      className="press hover:bg-muted aria-pressed:bg-muted aria-pressed:ring-foreground focus-visible:ring-ring flex h-18 items-center justify-center rounded-xl outline-none focus-visible:ring-3 aria-pressed:ring-2"
      onClick={onPick}
      type="button"
    >
      {children}
    </button>
  );
}

/** Its place shows while it's on its way. */
function Drawing({ url }: { url: string }) {
  const [isHere, setIsHere] = useState(false);

  return (
    // oxlint-disable-next-line next/no-img-element -- It's stored at the size it's drawn.
    <img
      alt=""
      className={cn("rounded-xl", !isHere && "bg-muted")}
      decoding="async"
      height={DRAWING_WIDTH}
      loading="lazy"
      onLoad={() => setIsHere(true)}
      src={url}
      width={DRAWING_WIDTH}
    />
  );
}

function Drawings({
  current,
  drawings,
  onPick,
  onShown,
}: {
  current: CoverChoice | null;
  drawings: readonly NamedDrawing[];
  onPick: (cover: CoverChoice) => void;
  /** Once they're here. */
  onShown: () => void;
}) {
  const names = useDrawingNames();
  const tellShown = useEffectEvent(onShown);

  useEffect(() => tellShown(), []);

  return drawings.map(({ drawing, name }) => (
    <Choice isPicked={current === name} key={name} name={names[name]} onPick={() => onPick(name)}>
      <Drawing url={drawing.smallUrl} />
    </Choice>
  ));
}

/** One press picks a cover and closes it. */
export function CoverPicker({
  current,
  drawings: { drawings, isFailed, load, retry },
  onClose,
  onPick,
  photo,
}: {
  current: CoverChoice | null;
  drawings: CoverDrawings;
  onClose: () => void;
  onPick: (cover: CoverChoice) => void;
  /** The lesson's own, when it opens on one. */
  photo: CoverPicture | null;
}) {
  const t = useExtracted();
  const popup = useRef<HTMLDivElement>(null);
  const findPicked = () => popup.current?.querySelector<HTMLElement>("[aria-pressed=true]");

  const loadOnce = useEffectEvent(() => {
    if (!drawings) {
      load();
    }
  });

  useEffect(() => loadOnce(), []);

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
          {isFailed ? (
            <ListLoadError onRetry={retry} />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
              {photo && (
                <Choice
                  isPicked={current === OWN_PICTURE}
                  name={t("The lesson’s first picture")}
                  onPick={() => pick(OWN_PICTURE)}
                >
                  <OwnPicture className="h-full rounded-xl border-0" picture={photo} />
                </Choice>
              )}
              {drawings ? (
                <Drawings
                  current={current}
                  drawings={drawings}
                  onPick={pick}
                  onShown={() => findPicked()?.focus()}
                />
              ) : (
                WAITING.map((place) => (
                  <span className="flex h-18 items-center justify-center" key={place}>
                    <Skeleton className="size-13 rounded-xl" />
                  </span>
                ))
              )}
            </div>
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
