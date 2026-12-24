"use client";

import { carryNeed } from "@/components/library/carried-need";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";

/** Leads to the page that makes a course, which opens with what was typed before there was a company. */
export function NeedLink({
  children,
  href,
  need,
}: {
  children: string;
  href: string;
  need: string;
}) {
  return (
    <LearnLink
      className={buttonVariants({ size: "lg" })}
      href={href}
      // That page's own sentence already ends in "to".
      onClick={() => carryNeed(need.replace(/^to\s+/iu, ""))}
    >
      {children}
    </LearnLink>
  );
}
