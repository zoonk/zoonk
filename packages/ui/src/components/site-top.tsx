"use client";

import { InlineScript } from "@zoonk/ui/components/inline-script";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useScrolled } from "@zoonk/ui/hooks/use-scrolled";
import { mergeRefs } from "@zoonk/ui/lib/utils";
import { watchLayout } from "@zoonk/ui/lib/watch-layout";
import { type ReactNode, type Ref } from "react";
import { SITE_MENU_ROOM_SCRIPT, fitSiteMenu } from "../lib/site-menu-room";

function keepMenuFitting(header: HTMLElement | null) {
  const row = header?.querySelector(".st-top-row");

  if (header && row) {
    return watchLayout(() => fitSiteMenu(header), [row, ...row.children]);
  }
}

/** Sticky: at rest it wears its page's first field (`tone`), and paper once the page has scrolled. */
export function SiteTop({
  children,
  ref,
  tone = "paper",
}: {
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  tone?: Tone;
}) {
  const scrolled = useScrolled();
  const mounted = useIsMounted();

  return (
    <header
      className="st-top"
      data-scrolled={scrolled || undefined}
      data-tone={tone}
      ref={mergeRefs(keepMenuFitting, ref)}
      suppressHydrationWarning
    >
      {children}
      {!mounted && <InlineScript script={SITE_MENU_ROOM_SCRIPT} />}
    </header>
  );
}
