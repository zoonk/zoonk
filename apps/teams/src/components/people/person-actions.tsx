"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { inviteAgainAction, takeOutAction } from "@/lib/actions/company-actions";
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
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { EllipsisIcon, MailIcon, UserMinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type Person = { hasCome: boolean; hasEmail: boolean; id: string; name: string };

function TakeOut({
  company,
  onClose,
  person: { id: personId, name },
}: {
  company: string;
  onClose: () => void;
  person: Person;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const today = useIsoToday();
  const [day, setDay] = useState(today);

  return (
    <ConfirmDialog
      action={t("Take them out")}
      busy={pending}
      description={t(
        "Your courses close for them on their next tap. What they finished stays with you, and their own Zoonk stays theirs.",
      )}
      onClose={onClose}
      onConfirm={() =>
        change(() => takeOutAction(company, { day, personId }), {
          onReady: () => router.push(getCompanyPath(company, "/people")),
          refusals: {
            lastOwner: t("A company always has an owner. Make somebody else one first."),
            ownersOnly: t("Only an owner can take an owner out."),
          },
        })
      }
      title={t("Take {name} out?", { name })}
    >
      <Field>
        <FieldLabel htmlFor={id}>{t("Their last day")}</FieldLabel>
        <Input
          id={id}
          max={today}
          onChange={(event) => setDay(event.target.value)}
          type="date"
          value={day}
        />
      </Field>
    </ConfirmDialog>
  );
}

/** What whoever runs it does about one person's place at the company. It goes in that person's page. */
export function PersonActions({ company, person }: { company: string; person: Person }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [leaving, setLeaving] = useState(false);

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
              busy={pending}
              edge="end"
              size="icon-sm"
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
                  refusals: { alreadyIn: t("They’re already in.") },
                })
              }
            >
              <MailIcon aria-hidden="true" />
              {t("Invite again")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setLeaving(true)} variant="destructive">
            <UserMinusIcon aria-hidden="true" />
            {t("Take out")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {leaving && <TakeOut company={company} onClose={() => setLeaving(false)} person={person} />}
    </>
  );
}
