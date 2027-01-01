"use client";

import { showCode } from "@zoonk/core/schools/keys/key-code";
import { type TownInvited } from "@zoonk/core/schools/town/invite-leaders";
import { type CardSchool } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { MailIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CardsToPrint } from "../invite/invitation-cards";
import { AT_ONCE } from "./send-leaders";

/** Invites whoever is filled in, and prints the codes of whoever has no address. */
export function InviteBar({
  isOne,
  onInvite,
  onPrint,
  pending,
  sentSoFar,
  toInvite,
  toPrint,
}: {
  /** One school is on the page, and nobody else is filled in. */
  isOne: boolean;
  onInvite: () => void;
  onPrint: () => void;
  pending: boolean;
  sentSoFar: number;
  toInvite: number;
  toPrint: number;
}) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions
        secondary={
          toPrint > 0 && (
            <Button
              disabled={pending}
              icon={<PrinterIcon aria-hidden="true" />}
              onClick={onPrint}
              size="xl"
              type="button"
              variant="outline"
            >
              {t("{count, plural, one {Print # code} other {Print # codes}}", { count: toPrint })}
            </Button>
          )
        }
      >
        <Button
          busy={pending}
          disabled={toInvite === 0}
          icon={<MailIcon aria-hidden="true" />}
          onClick={onInvite}
          size="xl"
          type="button"
        >
          {pending && toInvite > AT_ONCE
            ? t("{sent, number} of {all, number}", { all: toInvite, sent: sentSoFar })
            : t("{count, plural, =0 {Invite} one {Invite # person} other {Invite # people}}", {
                // One school on the page says whom by itself.
                count: isOne ? 0 : toInvite,
              })}
        </Button>
      </BottomBarActions>
    </BottomBar>
  );
}

/** The codes as cards to cut, for whoever takes them to each school. */
export function LeaderCodes({
  invited,
  onDone,
  town,
}: {
  /** Null while nobody prints. */
  invited: readonly TownInvited[] | null;
  onDone: () => void;
  town: CardSchool;
}) {
  const t = useExtracted();

  return (
    <CardsToPrint
      cards={
        invited?.flatMap(({ name, paper, school }) =>
          paper
            ? [
                {
                  address: `${new URL(paper.scans).host}/join`,
                  code: showCode(paper.code),
                  detail: school.name,
                  name,
                  scans: paper.scans,
                },
              ]
            : [],
        ) ?? null
      }
      onDone={onDone}
      school={town}
      title={t("Your code to join. Cut along the lines.")}
    />
  );
}
