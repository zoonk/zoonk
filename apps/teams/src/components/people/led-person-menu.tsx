"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { CalendarOffIcon, EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type AwayPerson, useAway } from "./away-sheet";

/** What whoever leads somebody may say of them, and nothing about their place at the company. */
export function LedPersonMenu({ company, person }: { company: string; person: AwayPerson }) {
  const t = useExtracted();
  const away = useAway({ company, person });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description: "Names a menu about one person of a company.",
                message: "More about {name}",
                values: { name: person.name },
              })}
              busy={away.pending}
              edge="end"
              size="icon-bar"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onClick={away.press}>
            <CalendarOffIcon aria-hidden="true" />
            {away.label}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {away.sheet}
    </>
  );
}
