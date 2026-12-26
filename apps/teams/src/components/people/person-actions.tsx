"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { MoreMenu } from "@/components/more-menu";
import { useChange } from "@/components/use-change";
import {
  changeLastDayAction,
  inviteAgainAction,
  takeOutAction,
} from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import {
  MailIcon,
  MergeIcon,
  PencilIcon,
  UserMinusIcon,
  UserRoundCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useAway } from "./away-sheet";
import { RenamePerson } from "./rename-person";
import { SameAsSheet } from "./same-as-sheet";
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
              "Your courses close for them on their next tap. What they finished stays with you until you delete it, and their own Zoonk stays theirs.",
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

export function PersonActions({
  company,
  person,
  teams,
}: {
  company: string;
  person: Person;
  teams: readonly Team[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [leaving, setLeaving] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const toLeavesAt = useLeavesAt();
  const away = useAway({ company, person });

  return (
    <>
      <MoreMenu
        busy={pending || away.pending}
        label={t({
          description: "Names a menu about one person of a company.",
          message: "More about {name}",
          values: { name: person.name },
        })}
      >
        {!person.hasCome && person.hasEmail && (
          <DropdownMenuItem
            onClick={() =>
              change(() => inviteAgainAction(company, person.id), {
                onReady: ({ leavesAt }) =>
                  showSuccessToast(
                    leavesAt
                      ? t({
                          description:
                            "Somebody was invited again, outside work hours. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
                          message: "The new invitation leaves {when}",
                          values: { when: toLeavesAt(leavesAt) },
                        })
                      : t("They get a new invitation"),
                  ),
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
              description: "In a menu about somebody whose last day was set: they stay after all.",
              message: "They’re staying",
            })}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setIsRenaming(true)}>
          <PencilIcon aria-hidden="true" />
          {t({ description: "Menu item: changes a team's name.", message: "Rename" })}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setIsMoving(true)}>
          <UsersIcon aria-hidden="true" />
          {t({
            description: "Menu item: opens the teams somebody is in, to move them.",
            message: "Change teams",
          })}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setIsJoining(true)}>
          <MergeIcon aria-hidden="true" />
          {t({
            description:
              "Menu item about somebody a company has twice: opens its people, to say which other one they are.",
            message: "Same person as…",
          })}
        </DropdownMenuItem>
        {away.item}
        <DropdownMenuItem onClick={() => setLeaving(true)} variant="destructive">
          <UserMinusIcon aria-hidden="true" />
          {t("Take out")}
        </DropdownMenuItem>
      </MoreMenu>
      {away.sheet}
      {isRenaming && (
        <RenamePerson company={company} onClose={() => setIsRenaming(false)} person={person} />
      )}
      {isMoving && (
        <TeamsSheet
          company={company}
          onClose={() => setIsMoving(false)}
          people={[person]}
          teams={teams}
        />
      )}
      {isJoining && (
        <SameAsSheet company={company} onClose={() => setIsJoining(false)} person={person} />
      )}
      {leaving && <TakeOut company={company} onClose={() => setLeaving(false)} person={person} />}
    </>
  );
}
