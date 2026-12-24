"use client";

import { Give } from "@/components/give/give";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePicking } from "./picking";
import { type Team, TeamsSheet } from "./teams-sheet";
import { WriteSheet } from "./write-sheet";

/** What to do with whoever is picked, at the foot of their list. */
export function PickedBar({
  company,
  teams,
}: {
  company: string;
  /** For whoever may move people between them. */
  teams?: readonly Team[];
}) {
  const t = useExtracted();
  const today = useIsoToday();
  const { isPicking, picked, stop } = usePicking();
  const [open, setOpen] = useState<"teams" | "write" | null>(null);
  const isEmpty = picked.length === 0;

  if (!isPicking) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions
        secondary={
          <>
            <Button disabled={isEmpty} onClick={() => setOpen("write")} size="lg" variant="outline">
              {t({
                description: "[button] Opens a message to the people somebody picked.",
                message: "Write",
              })}
            </Button>
            {teams && (
              <Button
                disabled={isEmpty}
                onClick={() => setOpen("teams")}
                size="lg"
                variant="outline"
              >
                {t({
                  description: "[button] Opens the teams to put the people somebody picked in.",
                  message: "Teams",
                })}
              </Button>
            )}
          </>
        }
      >
        <Give
          company={company}
          disabled={isEmpty}
          from={{ people: picked }}
          onGiven={stop}
          size="lg"
          today={new Date(today)}
          variant="default"
        >
          {isEmpty
            ? t({
                description: "[button] Gives a course or something else to do to people at work.",
                message: "Give",
              })
            : t({
                description:
                  "[button] Gives a course or something else to do to as many people as somebody picked.",
                message: "Give to {count, number}",
                values: { count: picked.length },
              })}
        </Give>
      </BottomBarActions>
      {open === "write" && (
        <WriteSheet
          company={company}
          onClose={() => setOpen(null)}
          onSent={() => {
            setOpen(null);
            stop();
          }}
          people={picked}
        />
      )}
      {open === "teams" && teams && (
        <TeamsSheet
          company={company}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            stop();
          }}
          people={picked}
          teams={teams}
        />
      )}
    </BottomBar>
  );
}
