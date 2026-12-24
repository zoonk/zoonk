"use client";

import { MoreMenu } from "@/components/more-menu";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { CalendarOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type AwayPerson, useAway } from "./away-sheet";

/** What whoever leads somebody may say of them, and nothing about their place at the company. */
export function LedPersonMenu({ company, person }: { company: string; person: AwayPerson }) {
  const t = useExtracted();
  const away = useAway({ company, person });

  return (
    <>
      <MoreMenu
        busy={away.pending}
        className="w-64"
        label={t({
          description: "Names a menu about one person of a company.",
          message: "More about {name}",
          values: { name: person.name },
        })}
      >
        <DropdownMenuItem onClick={away.press}>
          <CalendarOffIcon aria-hidden="true" />
          {away.label}
        </DropdownMenuItem>
      </MoreMenu>
      {away.sheet}
    </>
  );
}
