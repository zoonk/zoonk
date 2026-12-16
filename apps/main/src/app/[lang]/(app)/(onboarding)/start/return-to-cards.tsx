"use client";

import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { DRAFT_PARAM, REVIEW_PARAM } from "./start-params";

let router: ReturnType<typeof useRouter> | null = null;

function isCardMounted(draftId: string) {
  return document.querySelector(`[data-draft-id="${CSS.escape(draftId)}"]`) !== null;
}

/**
 * The address takes a card's name without a navigation, and Next.js restores such a history entry
 * as the page it was before: Back would show the empty goal box, or Today. A Back to a card that's
 * no longer mounted opens it as a page of its own instead. Runs once before hydration
 * (`instrumentation-client.ts`), so it hears the Back before Next.js does.
 */
export function openCardsOnReturn(): void {
  globalThis.addEventListener("popstate", (event) => {
    const { href, search } = globalThis.location;
    const query = new URLSearchParams(search);
    const draftId = query.get(DRAFT_PARAM);

    if (router && draftId && (query.has(REVIEW_PARAM) || !isCardMounted(draftId))) {
      event.stopImmediatePropagation();
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The browser's address is a page the learner already opened.
      router.replace(href as Route);
    }
  });
}

export function ReturnToCards() {
  const current = useRouter();

  useEffect(() => {
    router = current;
  }, [current]);

  return null;
}
