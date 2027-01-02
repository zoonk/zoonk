"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { toScreenPath } from "../lesson/screen-address";

/** From the lesson as people get it to the same screen in its editor. Each screen is an address, so only its frame loads ahead. */
export function EditScreen({ href, stepId }: { href: string; stepId: string | null }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({ className: "shrink-0", size: "icon-bar", variant: "ghost" })}
      href={toScreenPath(href, stepId)}
      prefetch="auto"
    >
      <PencilIcon aria-hidden="true" />
      <span className="sr-only">
        {t({
          description:
            "A pencil over a lesson somebody reads as people get it, for whoever may change it. Opens this screen where it's changed.",
          message: "Edit",
        })}
      </span>
    </LearnLink>
  );
}
