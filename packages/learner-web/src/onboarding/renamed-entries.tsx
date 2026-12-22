"use client";

import { getString } from "@zoonk/utils/json";
import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const RENAMED = "renamedStartPage";

let router: ReturnType<typeof useRouter> | null = null;

/** Without a navigation, so the screen stays as it is. `page` is null once the learner leaves it. */
export function renameEntry({ page, url }: { page: HTMLElement | null; url: URL }) {
  if (page) {
    page.dataset.startPage ??= crypto.randomUUID();
  }

  globalThis.history.replaceState({ [RENAMED]: page?.dataset.startPage ?? "left" }, "", url);
}

/**
 * Next.js restores a renamed history entry as the page it was before: Back would show the empty
 * goal box, or Today, under a card's address. Once the page that renamed it is gone, a Back opens
 * the address instead. Runs once before hydration (`instrumentation-client.ts`), so it hears the
 * Back before Next.js does.
 */
export function openRenamedEntriesOnReturn(): void {
  globalThis.addEventListener("popstate", (event) => {
    const page = getString(event.state, RENAMED);

    if (router && page && !document.querySelector(`[data-start-page="${page}"]`)) {
      event.stopImmediatePropagation();
      // oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- An app's own type check needs it: the browser's address is a page the learner already opened.
      router.replace(globalThis.location.href as Route);
    }
  });
}

export function RenamedEntries() {
  const current = useRouter();

  useEffect(() => {
    router = current;
  }, [current]);

  return null;
}
