"use client";

import { CharactersLeftWordsProvider } from "@zoonk/ui/components/characters-left";
import { useExtracted } from "next-intl";

export function CharactersLeftWords({ children }: { children: React.ReactNode }) {
  const t = useExtracted("shell");

  return (
    <CharactersLeftWordsProvider
      words={(count) =>
        t(
          "{count, plural, =0 {No characters left} one {# character left} other {# characters left}}",
          { count },
        )
      }
    >
      {children}
    </CharactersLeftWordsProvider>
  );
}
