"use client";

import { useExtracted } from "next-intl";

export function CharactersLeftText({ count }: { count: number }) {
  const t = useExtracted("shell");

  return t(
    "{count, plural, =0 {No characters left} one {# character left} other {# characters left}}",
    { count },
  );
}
