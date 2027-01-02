"use client";

import { CHOICE_CHIP_CLASS, PICKED_CHIP_CLASS } from "@zoonk/learn/_components/choice-chips";
import { cn } from "@zoonk/ui/lib/utils";

/** A choice that opens another page. */
export function LawChip({
  children,
  href,
  isHere,
}: {
  children: React.ReactNode;
  href: string;
  isHere: boolean;
}) {
  return (
    <a
      aria-current={isHere ? "page" : undefined}
      className={cn(CHOICE_CHIP_CLASS, "press", isHere && PICKED_CHIP_CLASS)}
      href={href}
    >
      {children}
    </a>
  );
}
