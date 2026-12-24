"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { GOAL_PANEL_CLASS } from "@zoonk/learn/onboarding/entry/goal-field";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** The box somebody types in lines its paperclip up with the words over it. `BoxLink` draws the same box. */
export const BOX_CLASSES = { controls: "[&>:first-child]:-ms-3 @xl:[&>:first-child]:ms-0" };

const LINE_CLASS = "py-[calc((var(--control-height)-1.5rem)/2)] text-lg leading-6";

/** The box that opens a page of its own to type in. What's typed never goes in an address. */
export function BoxLink({
  href,
  label,
  placeholder,
}: Record<"href" | "label" | "placeholder", string>) {
  const t = useExtracted();

  return (
    <LearnLink
      className={cn(
        GOAL_PANEL_CLASS,
        "hover:inset-ring-foreground/35 focus-visible:ring-ring/50 @container grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 p-3 outline-none focus-visible:ring-[3px]",
      )}
      href={href}
    >
      <span className="col-span-2 flex min-w-0 flex-wrap items-start @xl:col-span-1">
        <span
          className={cn(LINE_CLASS, "max-w-full shrink-0 pb-0 font-medium whitespace-pre-wrap")}
        >
          {label}{" "}
        </span>
        <span className={cn(LINE_CLASS, "text-muted-foreground min-w-0 grow basis-3/5")}>
          {placeholder}
        </span>
      </span>
      <span className="col-span-2 flex justify-end @xl:col-span-1">
        <span className={buttonVariants({ size: "lg" })}>
          {t({
            description: "Beside what a team has to learn: shows what it would make and its price.",
            message: "Continue",
          })}
        </span>
      </span>
    </LearnLink>
  );
}
