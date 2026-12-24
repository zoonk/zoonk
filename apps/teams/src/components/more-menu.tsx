"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The bare "…" that ends a page's bar or a row, and the menu it opens. */
export function MoreMenu({
  busy,
  children,
  className,
  label,
  row = false,
}: {
  busy?: boolean;
  children: React.ReactNode;
  /** The menu's own, such as its width. */
  className?: string;
  /** What it's about, when that isn't the page it's on. */
  label?: string;
  /** Smaller, at the end of a list's row. */
  row?: boolean;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={
              label ??
              t({
                description:
                  "[other-options] A menu or section of other options and links, like an app’s “More” menu.",
                message: "More",
              })
            }
            busy={busy}
            className={row ? "self-center" : undefined}
            edge="end"
            icon={<EllipsisIcon aria-hidden="true" />}
            size={row ? "icon-sm" : "icon-bar"}
            variant="ghost"
          />
        }
      />
      <DropdownMenuContent align="end" className={className}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
