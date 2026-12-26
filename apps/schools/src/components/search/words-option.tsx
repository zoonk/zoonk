"use client";

import { helpDraft, questionDraft } from "@/lib/typed-drafts";
import { LearnLink } from "@zoonk/learn/learn-link";
import { CommandItem } from "@zoonk/ui/components/command";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { ChartColumnIcon } from "lucide-react";

/** What was typed, sent on as it is: to our own numbers, or to our team. */
export type WordsRow = { id: string; kind: "ask" | "help"; words: string };

const WORDS_GO = {
  ask: { draft: questionDraft, href: "/ask", icon: ChartColumnIcon },
  help: { draft: helpDraft, href: "/help", icon: SendIcon },
} as const;

export function WordsOption({ onOpen, row }: { onOpen: () => void; row: WordsRow }) {
  const { kind, words } = row;
  const { draft, href, icon: Icon } = WORDS_GO[kind];

  return (
    <CommandItem
      onClick={() => {
        draft.keep(words);
        onOpen();
      }}
      render={<LearnLink href={href} />}
      value={row}
    >
      <Icon aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{words}</span>
    </CommandItem>
  );
}
