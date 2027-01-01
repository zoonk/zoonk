"use client";

import { type CompanyFont, drawLook } from "@zoonk/core/brands/look/draw-look";
import { type CompanyLook } from "@zoonk/core/brands/look/look-contract";
import { useState } from "react";

const without = (fonts: readonly CompanyFont[], others: readonly CompanyFont[]) =>
  fonts.filter(({ id }) => others.every((other) => other.id !== id));

/** The look someone is changing, ready to draw, by day or by night, with typefaces sent meanwhile. */
export function useShownLook({
  fonts: saved,
  look,
}: {
  fonts: readonly CompanyFont[];
  look: CompanyLook | null;
}) {
  const [isAsked, setIsAsked] = useState(false);
  const [sent, setSent] = useState<readonly CompanyFont[]>([]);
  const fonts = [...sent, ...without(saved, sent)];
  // One read again can have lost its dark colors.
  const isDark = isAsked && Boolean(look?.dark);

  return {
    drawn: look && drawLook({ fonts, look, reader: "team" }),
    fonts,
    isDark,
    onDark: setIsAsked,
    onFonts: (added: readonly CompanyFont[]) =>
      setSent((current) => [...without(added, current), ...current]),
    /** With no look the page is ours, which follows the device. */
    scheme: look ? (["light", "dark"] as const)[Number(isDark)] : undefined,
  };
}
