"use client";

import { type CollectionOpens } from "@zoonk/core/milestones/collection-contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/**
 * How the host opens a feature: a page by its address, or a stop of the goal's set, started as
 * Today starts it, which resolves to false when it couldn't open. Opening never starts AI work.
 */
export type CollectionLinks = {
  hrefOf: (opens: Exclude<CollectionOpens, { kind: "stop" }>) => string;
  openStop: (stop: Omit<Extract<CollectionOpens, { kind: "stop" }>, "kind">) => Promise<boolean>;
};

type CollectionOpen = { href: string } | { open: () => void; pending: boolean };

/** The feature's own door: its page, or the set's stop opened the way Today's row opens it. */
export function useCollectionOpen({
  links,
  opens,
}: {
  links: CollectionLinks;
  opens: CollectionOpens | undefined;
}): CollectionOpen | null {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  if (!opens) {
    return null;
  }

  if (opens.kind !== "stop") {
    return { href: links.hrefOf(opens) };
  }

  const { goalId, setId, stopKey } = opens;

  return {
    open: () => {
      startTransition(async () => {
        const { data: opened } = await safeAsync(() => links.openStop({ goalId, setId, stopKey }));

        if (!opened) {
          showErrorToast(t("We couldn't open this step. Try again."));
        }
      });
    },
    pending,
  };
}
