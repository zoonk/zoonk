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
  ChevronDownIcon,
  GlassesIcon,
  MessagesSquareIcon,
  PencilIcon,
  SmileIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { LearnLink } from "../learn-link";

export type BuddyHrefs = { collection: string; energy: string; memory: string };

/**
 * The buddy's name, opening what's the buddy's own: who it is, its collection, what it remembers, and
 * on a phone the past conversations the page's side shows on a computer.
 */
export function BuddyNameMenu({
  buddy,
  hrefs,
  name,
  onConversations,
  onEdit,
  deletion,
}: {
  buddy: ResolvedBuddy;
  hrefs: BuddyHrefs;
  name: string;
  /** Null while there are no past conversations. */
  onConversations: (() => void) | null;
  onEdit: () => void;
  deletion?: { disabled: boolean; open: () => void };
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <h1 className="flex">
        <DropdownMenuTrigger
          render={
            <Button
              className="min-h-control h-auto min-w-0 gap-1 px-2 py-0.5 text-xl font-semibold tracking-tight"
              variant="ghost"
            />
          }
        >
          <span className="truncate">{name}</span>
          <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4" />
        </DropdownMenuTrigger>
      </h1>

      <DropdownMenuContent align="center" className="w-60">
        <DropdownMenuItem onClick={onEdit}>
          {buddy.picked ? <PencilIcon aria-hidden="true" /> : <SmileIcon aria-hidden="true" />}
          {buddy.picked
            ? t({
                description: "[buddy] Opens changing the buddy. {buddy} is its name.",
                message: "Change {buddy}",
                values: { buddy: name },
              })
            : t("Choose your buddy")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<LearnLink href={hrefs.collection} />}>
          <GlassesIcon aria-hidden="true" />
          {t("Collection")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<LearnLink href={hrefs.memory} />}>
          <BrainCircuitIcon aria-hidden="true" />
          {t("What {buddy} remembers", { buddy: name })}
        </DropdownMenuItem>

        {onConversations && (
          <>
            <DropdownMenuSeparator className="min-[72rem]:hidden" />
            <DropdownMenuItem className="min-[72rem]:hidden" onClick={onConversations}>
              <MessagesSquareIcon aria-hidden="true" />
              {t("Past conversations")}
            </DropdownMenuItem>
          </>
        )}

        {deletion && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={deletion.disabled}
              onClick={deletion.open}
              variant="destructive"
            >
              <Trash2Icon aria-hidden="true" />
              {t("Delete conversation")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
