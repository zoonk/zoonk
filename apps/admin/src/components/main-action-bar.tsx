"use client";

import { Link } from "@/components/link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnterLink } from "@zoonk/ui/components/enter-button";
import { type Route } from "next";

/** A page's main action when it goes to another page, pinned in the bottom bar. */
export function MainActionBar({ children, href }: { children: React.ReactNode; href: Route }) {
  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink href={href} link={Link} size="xl">
          {children}
        </EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}
