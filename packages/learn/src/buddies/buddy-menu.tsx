"use client";

import { type ResolvedBuddy } from "@zoonk/core/profile/default-buddy";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import {
  BrainCircuitIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  GlassesIcon,
  MessagesSquareIcon,
  PencilIcon,
  SmileIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { LearnLink } from "../learn-link";

export type BuddyHrefs = { energy: string; logbook: string; memory: string };

/**
 * The buddy's name, opening what's the buddy's own: who it is, its glasses, what it remembers, its
 * weekly summary, and on a phone the past conversations the page's side shows on a computer.
 */
export function BuddyNameMenu({
  buddy,
  glassesCount,
  hrefs,
  name,
  onConversations,
  onEdit,
  onGlasses,
}: {
  buddy: ResolvedBuddy;
  glassesCount: string;
  hrefs: BuddyHrefs;
  name: string;
  /** Null while there are no past conversations. */
  onConversations: (() => void) | null;
  onEdit: () => void;
  onGlasses: () => void;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <h1 className="flex">
        <DropdownMenuTrigger
          render={
            <Button
              className="h-auto gap-1 px-2 py-0.5 text-xl font-semibold tracking-tight"
              variant="ghost"
            />
          }
        >
          {name}
          <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4" />
        </DropdownMenuTrigger>
      </h1>

      <DropdownMenuContent align="center" className="w-60">
        <DropdownMenuItem onClick={onEdit}>
          {buddy.picked ? <PencilIcon aria-hidden="true" /> : <SmileIcon aria-hidden="true" />}
          {buddy.picked ? t("Change {buddy}", { buddy: name }) : t("Choose your buddy")}
        </DropdownMenuItem>

        <DropdownMenuItem onClick={onGlasses}>
          <GlassesIcon aria-hidden="true" />
          <span className="flex-1">
            {t({
              description:
                "Names the glasses the learner has collected for their study buddy, as a row and a menu item that opens them; {buddy} is the buddy's name. A name, not an action.",
              message: "{buddy}'s glasses",
              values: { buddy: name },
            })}
          </span>
          <span className="text-muted-foreground text-xs tabular-nums">{glassesCount}</span>
        </DropdownMenuItem>

        <DropdownMenuItem render={<LearnLink href={hrefs.memory} />}>
          <BrainCircuitIcon aria-hidden="true" />
          {t("What {buddy} remembers", { buddy: name })}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {onConversations && (
          <DropdownMenuItem className="min-[72rem]:hidden" onClick={onConversations}>
            <MessagesSquareIcon aria-hidden="true" />
            {t("Past conversations")}
          </DropdownMenuItem>
        )}

        <DropdownMenuItem render={<LearnLink href={hrefs.logbook} />}>
          <CalendarDaysIcon aria-hidden="true" />
          {t("Weekly summary")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
