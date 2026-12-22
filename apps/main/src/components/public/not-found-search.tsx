"use client";

import { useFrameLearner } from "@/components/learner/learner-seed-provider";
import { getNotFoundSearchWord } from "@/lib/not-found-search-word";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { searchInCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { cn } from "@zoonk/ui/lib/utils";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense } from "react";

const BUDDY_CLASS = "[--buddy-height:8rem]";

function LearnerBuddy() {
  const learner = useFrameLearner();

  if (learner.status === "not-loaded") {
    return <span aria-hidden="true" className={cn(BUDDY_CLASS, "block h-(--buddy-height)")} />;
  }

  return (
    <BuddyArt
      buddy={learner.status === "ready" ? learner.summary.buddy : null}
      className={BUDDY_CLASS}
      expression="think"
      fit="ink"
    />
  );
}

/** The learner's buddy, puzzled; the same room stays empty until it's known which buddy. */
export function NotFoundBuddy() {
  return (
    <Suspense
      fallback={<span aria-hidden="true" className={cn(BUDDY_CLASS, "block h-(--buddy-height)")} />}
    >
      <LearnerBuddy />
    </Suspense>
  );
}

function browserSearchWord() {
  return getNotFoundSearchWord(globalThis.location.pathname);
}

function SearchField({ word }: { word: string }) {
  const t = useExtracted();

  return (
    <button
      aria-haspopup="dialog"
      aria-label={word ? t("Search for {words}", { words: word }) : undefined}
      className="border-input hover:bg-muted/60 focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 text-start transition-colors outline-none focus-visible:ring-[3px]"
      onClick={() => searchInCommandPalette(word || browserSearchWord())}
      type="button"
    >
      <SearchIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
      <span className={cn("min-w-0 truncate", !word && "text-faint")}>
        {word || t("Search or ask…")}
      </span>
    </button>
  );
}

/** The catalog can be rewritten to a shared 404 URL. Only the browser knows what was typed. */
export function CatalogNotFoundSearch() {
  const word = useBrowserValue(browserSearchWord, () => "");
  return <SearchField word={word} />;
}

function PathSearchField() {
  return <SearchField word={getNotFoundSearchWord(usePathname())} />;
}

/**
 * A search field holding the words the missing page's path was after; it opens their results. The
 * path is known only when the page is asked for, so a prerendered page shows the empty field first.
 */
export function NotFoundSearch() {
  return (
    <Suspense fallback={<SearchField word="" />}>
      <PathSearchField />
    </Suspense>
  );
}
