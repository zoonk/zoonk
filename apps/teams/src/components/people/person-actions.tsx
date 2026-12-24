"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import {
  changeLastDayAction,
  inviteAgainAction,
  takeOutAction,
} from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import {
  CalendarOffIcon,
  EllipsisIcon,
  MailIcon,
  UserMinusIcon,
  UserRoundCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useAway } from "./away-sheet";
import { type Team, TeamsSheet } from "./teams-sheet";
import { useBringBack } from "./use-bring-back";

type Person = {
  groups: readonly Team[];
  hasCome: boolean;
  hasEmail: boolean;
  id: string;
  isAway: boolean;
  lastDay: string | null;
  name: string;
};

function TakeOut({
  company,
  onClose,
  person: { id: personId, lastDay, name },
}: {
  company: string;
  onClose: () => void;
  person: Person;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const { bringBack } = useBringBack(company);
  const today = useIsoToday();
  const [day, setDay] = useState(lastDay ?? today);
  const isAhead = day > today;
  const isLate = day !== "" && day < today;

  return (
    <ConfirmDialog
      action={isAhead ? t("Set their last day") : t("Take them out")}
      busy={pending}
      description={
        isAhead
          ? t("They go on until then, and see what goes with them.")
          : t(
              "Your courses close for them on their next tap. What they finished stays with you, and their own Zoonk stays theirs.",
            )
      }
      onClose={onClose}
      onConfirm={() =>
        change(() => (isAhead ? changeLastDayAction : takeOutAction)(company, { day, personId }), {
          onReady: () => {
            if (isAhead) {
              onClose();
              return;
            }

            router.push(getCompanyPath(company, "/people"));

            showSuccessToast(
              t({
                description: "Somebody was just taken out of a company.",
                message: "{name} is out",
                values: { name },
              }),
              { label: t("Undo"), onClick: () => bringBack({ id: personId, name }) },
            );
          },
          refusals: {
            lastOwner: t("A company always has an owner. Make somebody else one first."),
            ownersOnly: t("Only an owner can take an owner out."),
            passed: t("That day passed."),
          },
        })
      }
      title={t("Take {name} out?", { name })}
    >
      <Field>
        <FieldLabel htmlFor={id}>{t("Their last day")}</FieldLabel>
        <Input
          aria-describedby={isLate ? `${id}-late` : undefined}
          id={id}
          onChange={(event) => setDay(event.target.value)}
          type="date"
          value={day}
        />
        {isLate && (
          <FieldDescription id={`${id}-late`}>
            {t({
              description:
                "Under somebody's last day, when it already passed. The company pays for them by the day, until today.",
              message: "They count until today",
            })}
          </FieldDescription>
        )}
      </Field>
    </ConfirmDialog>
  );
}

/** What whoever runs it does about one person's place at the company. It goes in that person's page. */
export function PersonActions({
  company,
  person,
  teams,
}: {
  company: string;
  person: Person;
  /** Every one there is, to put them in. */
  teams: readonly Team[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [leaving, setLeaving] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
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
              busy={pending || away.pending}
              edge="end"
              size="icon-bar"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {!person.hasCome && person.hasEmail && (
            <DropdownMenuItem
              onClick={() =>
                change(() => inviteAgainAction(company, person.id), {
                  onReady: () => showSuccessToast(t("They get a new invitation")),
                  refusals: {
                    alreadyIn: t({
                      description: "Somebody was invited again who already joined the company.",
                      message: "They’re already in.",
                    }),
                  },
                })
              }
            >
              <MailIcon aria-hidden="true" />
              {t("Invite again")}
            </DropdownMenuItem>
          )}
          {person.lastDay && (
            <DropdownMenuItem
              onClick={() =>
                change(() => changeLastDayAction(company, { day: null, personId: person.id }), {
                  onReady: () => showSuccessToast(t("They stay")),
                  refusals: { ownersOnly: t("Only an owner can take an owner out.") },
                })
              }
            >
              <UserRoundCheckIcon aria-hidden="true" />
              {t({
                description:
                  "In a menu about somebody whose last day was set: they stay after all.",
                message: "They’re staying",
              })}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setIsMoving(true)}>
            <UsersIcon aria-hidden="true" />
            {t({
              description: "Menu item: opens the teams somebody is in, to move them.",
              message: "Change teams",
            })}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={away.press}>
            <CalendarOffIcon aria-hidden="true" />
            {away.label}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setLeaving(true)} variant="destructive">
            <UserMinusIcon aria-hidden="true" />
            {t("Take out")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {away.sheet}
      {isMoving && (
        <TeamsSheet
          company={company}
          onClose={() => setIsMoving(false)}
          people={[person]}
          teams={teams}
        />
      )}
      {leaving && <TakeOut company={company} onClose={() => setLeaving(false)} person={person} />}
    </>
  );
}
