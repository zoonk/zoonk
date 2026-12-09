"use client";

import { CharactersLeftWordsProvider } from "@zoonk/ui/components/characters-left";
import { lazy } from "react";

const CharactersLeftText = lazy(() =>
  import("./characters-left-text").then((module) => ({ default: module.CharactersLeftText })),
);

export function CharactersLeftWords({ children }: { children: React.ReactNode }) {
  return (
    <CharactersLeftWordsProvider words={CharactersLeftText}>{children}</CharactersLeftWordsProvider>
  );
}
