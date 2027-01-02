"use client";

import { type KeyPicture } from "@zoonk/core/schools/keys/key-pictures";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** What each picture is called, said out loud and to screen readers. */
export function usePictureNames(): Record<KeyPicture, string> {
  const t = useExtracted();

  return {
    apple: t("Apple"),
    ball: t({ description: "A beach ball, a picture a child taps.", message: "Ball" }),
    boat: t("Boat"),
    cat: t("Cat"),
    fish: t({ description: "The animal, a picture a child taps.", message: "Fish" }),
    flower: t("Flower"),
    house: t("House"),
    moon: t("Moon"),
    star: t({ description: "In the sky, a picture a child taps.", message: "Star" }),
    sun: t("Sun"),
    tree: t("Tree"),
    umbrella: t("Umbrella"),
  };
}

/** Its name sits on what holds it, so the picture itself says nothing. */
export function KeyPictureArt({ className, name }: { className?: string; name: KeyPicture }) {
  return (
    <svg aria-hidden="true" className={cn("size-full", className)}>
      <use href={`/key-pictures.svg#${name}`} />
    </svg>
  );
}
