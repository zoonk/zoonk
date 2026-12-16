"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useParams } from "next/navigation";
import { createContext, use } from "react";
import { type BuddyPageRead } from "./buddy-first-page";

function createBuddyPages() {
  const read = new Map<string, BuddyPageRead>();

  return {
    isOfAnotherGoal: (id: string) => read.get(id)?.ofAnotherGoal === true,
    keep: (page: BuddyPageRead) => {
      if (page.conversationId) {
        read.set(page.conversationId, page);
      }
    },
    missing: (id: string) => read.get(id)?.missing,
    readOf: (id: string) => read.get(id)?.thread ?? null,
  };
}

const BuddyPagesContext = createContext<ReturnType<typeof createBuddyPages> | null>(null);

/**
 * What the buddy's pages read of the conversations their URLs named. The layout draws the
 * conversation, so a page draws nothing and keeps its read here, while rendering, as the page is
 * drawn before the conversation.
 */
export function BuddyPages({ children }: { children: React.ReactNode }) {
  const pages = useFirstValue(createBuddyPages);
  return <BuddyPagesContext value={pages}>{children}</BuddyPagesContext>;
}

/**
 * The first page's read comes from the server's render as `first`: while hydrating, the page is
 * drawn after what's around it.
 */
export function useBuddyPages(first: BuddyPageRead | null) {
  const pages = use(BuddyPagesContext);

  if (!pages) {
    throw new Error("The buddy's pages and its conversation must be inside BuddyPages");
  }

  if (first) {
    pages.keep(first);
  }

  return pages;
}

export function BuddyPage(page: BuddyPageRead) {
  useBuddyPages(page);
  return null;
}

export function BuddyPageContent({
  children,
  firstPage,
}: {
  children: React.ReactNode;
  firstPage: BuddyPageRead | null;
}) {
  const pages = useBuddyPages(firstPage);
  const { conversationId } = useParams<{ conversationId?: string }>();

  return conversationId ? (pages.missing(conversationId) ?? children) : children;
}
