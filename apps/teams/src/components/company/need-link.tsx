"use client";

import { carryNeed } from "@/components/library/carried-need";
import { LearnLink } from "@zoonk/learn/learn-link";
import { type Button, buttonVariants } from "@zoonk/ui/components/button";

/** Leads to the page that makes a course, which opens with this sentence already typed. */
export function NeedLink({
  children,
  href,
  need,
  size = "lg",
  variant,
}: { children: string; href: string; need: string } & Pick<
  React.ComponentProps<typeof Button>,
  "size" | "variant"
>) {
  return (
    <LearnLink
      className={buttonVariants({ size, variant })}
      href={href}
      // That page's own sentence already ends in "to".
      onClick={() => carryNeed(need.replace(/^to\s+/iu, ""))}
    >
      {children}
    </LearnLink>
  );
}
