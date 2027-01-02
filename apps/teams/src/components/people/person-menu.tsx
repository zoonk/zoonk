"use client";

import { MoreMenu } from "@/components/more-menu";
import { useChange } from "@/components/use-change";
import { changeLastDayAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import {
  AtSignIcon,
  CopyIcon,
  KeyRoundIcon,
  MailIcon,
  PencilIcon,
  UserMinusIcon,
  UserRoundCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type AwayPerson, useAway } from "./away-sheet";
import { type MonthBuddy, useBuddy } from "./buddy";
import { ChangeEmail } from "./change-email";
import { RenamePerson } from "./rename-person";
import { TakeOut } from "./take-out";
import { type Team, TeamsSheet } from "./teams-sheet";
import { useInvite } from "./use-invite";

type Place = {
  /** Not by the same person twice in one day. */
  canInvite: boolean;
  email: string;
  hasCome: boolean;
  invitation: { isSent: boolean } | null;
  lastDay: string | null;
};

type MenuPerson = AwayPerson & { groups: readonly Team[] };
type Open = "email" | "name" | "out" | "teams";

function InviteItem({ onClick, place }: { onClick: () => void; place: Place }) {
  const t = useExtracted();

  return (
    place.canInvite && (
      <DropdownMenuItem onClick={onClick}>
        <MailIcon aria-hidden="true" />
        {place.invitation?.isSent
          ? t("Invite again")
          : t({
              description:
                "In a menu about somebody new, whose invitation didn't leave yet: it leaves at once.",
              message: "Invite now",
            })}
      </DropdownMenuItem>
    )
  );
}

function StayItem({
  company,
  personId,
  place,
}: {
  company: string;
  personId: string;
  place: Place;
}) {
  const t = useExtracted();
  const { change } = useChange();

  return (
    place.lastDay && (
      <DropdownMenuItem
        onClick={() =>
          change(() => changeLastDayAction(company, { day: null, personId }), {
            onReady: () => showSuccessToast(t("They stay")),
            refusals: { ownersOnly: t("Only an owner can take an owner out.") },
          })
        }
      >
        <UserRoundCheckIcon aria-hidden="true" />
        {t({
          description: "In a menu about somebody whose last day was set: they stay after all.",
          message: "They’re staying",
        })}
      </DropdownMenuItem>
    )
  );
}

function EmailItem({ email }: { email: string }) {
  const t = useExtracted();
  const { copy } = useClipboard();

  const press = async () => {
    if (await copy(email)) {
      showSuccessToast(t("Copied"));
    } else {
      showErrorToast(t("Something went wrong. Try again."));
    }
  };

  return (
    <DropdownMenuItem
      aria-label={t({
        description: "Menu item: copies somebody's email. {email} is that email.",
        message: "Copy {email}",
        values: { email },
      })}
      onClick={press}
    >
      <CopyIcon aria-hidden="true" />
      <span className="min-w-0 truncate">{email}</span>
    </DropdownMenuItem>
  );
}

/** What whoever runs the company changes about somebody's place there. */
function PlaceItems({
  company,
  onOpen,
  place,
}: {
  company: string;
  onOpen: (open: Open) => void;
  place: Place;
}) {
  const t = useExtracted();

  return (
    <>
      <DropdownMenuItem onClick={() => onOpen("name")}>
        <PencilIcon aria-hidden="true" />
        {t({ description: "Menu item: changes a team's name.", message: "Rename" })}
      </DropdownMenuItem>
      {!place.hasCome && (
        <DropdownMenuItem onClick={() => onOpen("email")}>
          <AtSignIcon aria-hidden="true" />
          {t({
            description: "Menu item: puts right the email of somebody who never logged in.",
            message: "Change email",
          })}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => onOpen("teams")}>
        <UsersIcon aria-hidden="true" />
        {t({
          description: "Menu item: opens the teams somebody is in, to move them.",
          message: "Change teams",
        })}
      </DropdownMenuItem>
      <DropdownMenuItem render={<LearnLink href={getCompanyPath(company, "/settings/roles")} />}>
        <KeyRoundIcon aria-hidden="true" />
        {t({
          description:
            "Menu item about somebody at a company: opens the page that says who may do what there.",
          message: "What they can do here",
        })}
      </DropdownMenuItem>
    </>
  );
}

/** Whoever leads somebody says they're away and picks their buddy. Their place there is for whoever runs it. */
export function PersonMenu({
  company,
  month,
  person,
  place,
  teams,
}: {
  company: string;
  /** Only while they're in their first month. */
  month: { buddy: MonthBuddy | null; today: Date } | null;
  person: MenuPerson;
  place: Place | null;
  teams: readonly Team[];
}) {
  const t = useExtracted();
  const { id, name } = person;
  const [open, setOpen] = useState<Open | null>(null);
  const { invite, pending: inviting } = useInvite(company, id);
  const away = useAway({ company, person });
  const buddy = useBuddy({ company, month, person });
  const onClose = () => setOpen(null);

  return (
    <>
      <MoreMenu
        busy={inviting || away.pending}
        label={t({
          description: "Names a menu about one person of a company.",
          message: "More about {name}",
          values: { name },
        })}
      >
        {place && <InviteItem onClick={invite} place={place} />}
        {place && <StayItem company={company} personId={id} place={place} />}
        {buddy.item}
        {away.item}
        {place && <EmailItem email={place.email} />}
        {place && <PlaceItems company={company} onOpen={setOpen} place={place} />}
        {place && (
          <DropdownMenuItem onClick={() => setOpen("out")} variant="destructive">
            <UserMinusIcon aria-hidden="true" />
            {t({
              description: "[button] A button. Takes a person out of the company.",
              message: "Take out",
            })}
          </DropdownMenuItem>
        )}
      </MoreMenu>
      {away.sheet}
      {buddy.sheet}
      {open === "name" && <RenamePerson company={company} onClose={onClose} person={person} />}
      {place && open === "email" && (
        <ChangeEmail company={company} onClose={onClose} person={{ email: place.email, id }} />
      )}
      {open === "teams" && (
        <TeamsSheet company={company} onClose={onClose} people={[person]} teams={teams} />
      )}
      {place && open === "out" && (
        <TakeOut
          company={company}
          onClose={onClose}
          person={{ id, lastDay: place.lastDay, name }}
        />
      )}
    </>
  );
}
