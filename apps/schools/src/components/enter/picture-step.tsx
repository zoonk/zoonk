"use client";

import { KeyPictureArt, usePictureNames } from "@/components/keys/key-picture";
import { StepBack } from "@/components/setup/step-back";
import {
  KEY_PICTURES,
  type KeyPicture,
  PICTURES_TO_TAP,
} from "@zoonk/core/schools/keys/key-pictures";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { Volume2Icon, VolumeXIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Said by the device itself, so nothing about a child leaves it. */
function sayAloud(words: string, language: string) {
  if (!("speechSynthesis" in globalThis)) {
    return;
  }

  const said = new SpeechSynthesisUtterance(words);
  said.lang = language;
  speechSynthesis.cancel();
  speechSynthesis.speak(said);
}

/** How many are tapped, and never which. */
function TappedDots({ count, isWrong }: { count: number; isWrong: boolean }) {
  const t = useExtracted();

  return (
    <div className={cn("flex h-4 items-center gap-3", isWrong && "motion-safe:animate-shake")}>
      {Array.from({ length: PICTURES_TO_TAP }, (_, index) =>
        isWrong ? (
          <XIcon
            aria-hidden="true"
            className="text-destructive size-4"
            key={index}
            strokeWidth={4}
          />
        ) : (
          <span
            aria-hidden="true"
            className={cn("size-4 rounded-full", index < count ? "bg-foreground" : "bg-surface-3")}
            key={index}
          />
        ),
      )}
      <span className="sr-only" role="status">
        {isWrong
          ? t("Not those. Try again.")
          : t("{count, number} of {total, number}", { count, total: PICTURES_TO_TAP })}
      </span>
    </div>
  );
}

/**
 * Their pictures in order. None stays marked after the tap, so whoever sits beside them learns nothing from
 * the screen.
 */
export function PictureStep({
  className,
  isEntering,
  isWrong,
  number,
  onBack,
  onTapped,
  onTry,
}: {
  className: string;
  isEntering: boolean;
  isWrong: boolean;
  number: number;
  onBack: () => void;
  onTapped: (given: string) => void;
  /** A new try began, so the last one's answer goes. */
  onTry: () => void;
}) {
  const t = useExtracted();
  const names = usePictureNames();
  const language = useAppLocale();
  const [tapped, setTapped] = useState<KeyPicture[]>([]);
  const [isLoud, setIsLoud] = useState(false);
  const shown = isEntering ? PICTURES_TO_TAP : tapped.length;

  function tap(name: KeyPicture) {
    if (isEntering) {
      return;
    }

    if (isLoud) {
      sayAloud(names[name], language);
    }

    const next = [...tapped, name];
    onTry();

    if (next.length === PICTURES_TO_TAP) {
      setTapped([]);
      onTapped(next.join(" "));
    } else {
      setTapped(next);
    }
  }

  return (
    <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
      <header className="flex min-h-16 items-center justify-between px-(--page-gutter)">
        <StepBack onBack={onBack} />
        <Button
          aria-label={t("Say each picture out loud")}
          aria-pressed={isLoud}
          edge="end"
          onClick={() => setIsLoud(!isLoud)}
          size="icon-lg"
          type="button"
          variant="ghost"
        >
          {isLoud ? <Volume2Icon aria-hidden="true" /> : <VolumeXIcon aria-hidden="true" />}
        </Button>
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center px-(--page-gutter) pb-8 sm:max-w-xl sm:pt-6">
        <h1 className="flex flex-col items-center gap-2">
          <span className="sr-only">{t("Tap your pictures")}</span>
          <span className="bg-muted flex size-20 items-center justify-center rounded-full text-3xl font-semibold tabular-nums">
            {number}
          </span>
          <span className="text-muted-foreground text-sm font-medium">{className}</span>
        </h1>
        <div className="mt-5">
          <TappedDots count={shown} isWrong={isWrong} />
        </div>
        <div className="mt-7 grid w-full grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {KEY_PICTURES.map((name) => (
            <button
              aria-disabled={isEntering || undefined}
              aria-label={names[name]}
              className="bg-muted/60 focus-visible:ring-ring/50 flex aspect-square touch-manipulation items-center justify-center rounded-3xl outline-none select-none focus-visible:ring-[3px] active:scale-95 motion-reduce:active:scale-100"
              key={name}
              onClick={() => tap(name)}
              type="button"
            >
              <KeyPictureArt className="size-[62%]" name={name} />
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
