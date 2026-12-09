"use client";

import { type CollectionOpens } from "@zoonk/core/milestones/collection-contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/**
 * How the host opens a feature: a page by its address, or one of today's blocks, which resolves to
 * false when it couldn't open. Opening never starts AI work.
 */
export type CollectionLinks = {
  hrefOf: (opens: Exclude<CollectionOpens, { kind: "block" }>) => string;
  openBlock: (blockId: string) => Promise<boolean>;
};

type CollectionOpen = { href: string } | { open: () => void; pending: boolean };

/** The feature's own door: its page, or today's block opened the way its row opens it. */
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

  if (opens.kind !== "block") {
    return { href: links.hrefOf(opens) };
  }

  return {
    open: () => {
      startTransition(async () => {
        const { data: opened } = await safeAsync(() => links.openBlock(opens.blockId));

        if (!opened) {
          showErrorToast(t("We couldn't open this step. Try again."));
        }
      });
    },
    pending,
  };
}
