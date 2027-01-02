"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { useRoleName } from "@/components/people/role-name";
import { useJobWords } from "@/components/people/use-job-words";
import { JobFields, useJob } from "@/components/roles/job-fields";
import { useRoleProblems } from "@/components/roles/use-role-problems";
import { inviteWhoAskedAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type WhoAsked } from "@zoonk/core/schools/invitations/get-join-asks";
import { type inviteWhoAskedInput } from "@zoonk/core/schools/invitations/invite-who-asked";
import { isUnwritten } from "@zoonk/core/schools/invitations/is-unwritten";
import { type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { Field, FieldError, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type z } from "zod";
import { EMAIL } from "./invite-staff";

type Alike = WhoAsked["alike"][number];

export type JobChoice = { name: string | null; reach: RoleReach; role: string };

const NEW = "new";

function WhoField({
  alike,
  onPick,
  sayJob,
  who,
}: {
  alike: readonly Alike[];
  onPick: (who: string) => void;
  sayJob: (one: Alike) => string;
  who: string | null;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({
          description: "Somebody asked to join a school with the same name as someone on its list.",
          message: "Is this someone on your list?",
        })}
      </FieldLabel>
      <NativeSelect id={id} onChange={(event) => onPick(event.target.value)} value={who ?? ""}>
        <NativeSelectOption disabled value="">
          {t({ description: "Nothing is picked yet in a list.", message: "Choose" })}
        </NativeSelectOption>
        {alike.map((one) => (
          <NativeSelectOption key={one.personId} value={one.personId}>
            {[one.name, sayJob(one), one.emails[0]].filter(Boolean).join(", ")}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value={NEW}>
          {t({ description: "Nobody on the school's list.", message: "No, someone new" })}
        </NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}

/** A name proves nobody, so whoever the school lists by it is invited where the school knows them. */
function KnownEmailField({
  email,
  listed: { emails, name },
  onEmail,
  ownEmail,
}: {
  email: string;
  listed: Alike;
  onEmail: (email: string) => void;
  /** What whoever asked signs in with. */
  ownEmail: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({
          description:
            "The office invites someone on its list, at the address it already knows is theirs.",
          message: "Which email do you have for {name}?",
          values: { name },
        })}
      </FieldLabel>
      <Input
        autoComplete="off"
        id={id}
        inputMode="email"
        onChange={(event) => onEmail(event.target.value)}
        type="email"
        value={email}
      />
      {isUnwritten({ email, emails, ownEmail }) && (
        <FieldError>
          {t({
            description:
              "Under the email the office types for {name}, who is on its list, when it's the address of whoever asked to join.",
            message: "They asked from this address. If it’s {name}’s, add it on their page first.",
            values: { name },
          })}
        </FieldError>
      )}
    </Field>
  );
}

/** Whom they're invited as, or null until enough is picked. */
function toInvited({
  email,
  job,
  listed,
  ownEmail,
  who,
}: {
  /** Where the school knows somebody on its list. */
  email: string;
  job: ReturnType<typeof useJob>["job"];
  /** Whom the office says they are, when only the name is the same. */
  listed: Alike | undefined;
  ownEmail: string;
  who: string | null;
}): z.input<typeof inviteWhoAskedInput>["as"] | null {
  if (who === NEW) {
    return job ? { places: job.places, role: job.role } : null;
  }

  if (!listed) {
    return who === null ? null : { email: null, personId: who };
  }

  return EMAIL.test(email) && !isUnwritten({ email, emails: listed.emails, ownEmail })
    ? { email, personId: listed.personId }
    : null;
}

/** Who they are and where the invitation goes are the account's own, unless the school lists somebody by that name. */
export function InviteWhoAsked({
  ask,
  choices,
  jobs,
  onClose,
  schoolId,
}: {
  ask: WhoAsked;
  choices: readonly TeachingChoice[];
  jobs: readonly JobChoice[];
  onClose: () => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const why = useRoleProblems();
  const { change, pending } = useChange();

  const roles = jobs.map(({ name: own, reach, role }) => ({
    name: own ?? nameRole(role),
    reach,
    role,
  }));

  const state = useJob({ choices, roles });
  const nameJobs = useJobWords();
  const { alike, email, known, name } = ask;
  // An address the school wrote down says who it is. A name is only what somebody typed.
  const [who, setWho] = useState(known?.personId ?? (alike.length > 0 ? null : NEW));
  const [typed, setTyped] = useState("");
  const listed = known ? undefined : alike.find(({ personId }) => personId === who);
  const listedEmail = typed.trim();

  const invited = toInvited({ email: listedEmail, job: state.job, listed, ownEmail: email, who });

  const sayJob = (one: Alike) => nameJobs(one.jobs).join(", ");

  const pickWho = (next: string) => {
    setWho(next);
    setTyped(alike.find(({ personId }) => personId === next)?.emails[0] ?? "");
  };

  const send = (as: NonNullable<typeof invited>) =>
    change(() => inviteWhoAskedAction({ as, askId: ask.id, schoolId, seen: { email, name } }), {
      onDone: ({ sent }) => {
        onClose();

        if (sent) {
          const to = listed ? listedEmail : email;
          showSuccessToast(t("Invitation sent to {email}", { email: to }));
        } else {
          showErrorToast(t("We couldn’t email {names}. Try again.", { names: name }));
        }
      },
      why: {
        ...why,
        answered: t({
          description: "Another person already invited or turned down who asked to join.",
          message: "Someone answered this already.",
        }),
        changed: t({
          description: "Somebody who asked to join a school changed their name or email meanwhile.",
          message: "Their name or email changed. Look again.",
        }),
      },
    });

  return (
    <FormSheet
      action={t({ description: "Emails an invitation to one person.", message: "Invite" })}
      busy={pending}
      canSave={invited !== null}
      onClose={onClose}
      onSubmit={() => invited && send(invited)}
      title={name}
    >
      <p className="text-muted-foreground text-sm wrap-anywhere">{email}</p>
      {known && <p className="text-base">{sayJob(known)}</p>}
      {!known && alike.length > 0 && (
        <WhoField alike={alike} onPick={pickWho} sayJob={sayJob} who={who} />
      )}
      {listed && (
        <KnownEmailField email={typed} listed={listed} onEmail={setTyped} ownEmail={email} />
      )}
      {who === NEW && (
        <JobFields choices={choices} roles={roles} schoolId={schoolId} state={state} />
      )}
    </FormSheet>
  );
}
