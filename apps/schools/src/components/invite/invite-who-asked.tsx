"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { useRoleName } from "@/components/people/role-name";
import { type ClassChoice } from "@/components/roles/give-role";
import { useRoleProblems } from "@/components/roles/use-role-problems";
import { inviteWhoAskedAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type WhoAsked } from "@zoonk/core/schools/invitations/get-join-asks";
import { type inviteWhoAskedInput } from "@zoonk/core/schools/invitations/invite-who-asked";
import { type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type z } from "zod";
import { EMAIL } from "./invite-staff";

export type JobChoice = { name: string | null; reach: RoleReach; role: string };

const FIRST_JOB = "teacher";
const NEW = "new";

function ClassField({
  classes,
  classId,
  onPick,
}: {
  classes: readonly ClassChoice[];
  classId: string;
  onPick: (classId: string) => void;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Which class?")}</FieldLabel>
      <NativeSelect id={id} onChange={(event) => onPick(event.target.value)} value={classId}>
        {classes.map((one) => (
          <NativeSelectOption key={one.id} value={one.id}>
            {one.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

function WhoField({
  alike,
  onPick,
  sayJob,
  who,
}: {
  alike: WhoAsked["alike"];
  onPick: (who: string) => void;
  sayJob: (one: WhoAsked["alike"][number]) => string;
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
            {[one.name, sayJob(one), one.email].filter(Boolean).join(", ")}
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
  name,
  onEmail,
}: {
  email: string;
  name: string;
  onEmail: (email: string) => void;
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
    </Field>
  );
}

function JobField({
  jobs,
  onPick,
  role,
}: {
  jobs: readonly JobChoice[];
  onPick: (role: string) => void;
  role: string;
}) {
  const t = useExtracted();
  const id = useId();
  const nameRole = useRoleName();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({ description: "Over someone's jobs at a school.", message: "Works here as" })}
      </FieldLabel>
      <NativeSelect id={id} onChange={(event) => onPick(event.target.value)} value={role}>
        {jobs.map((job) => (
          <NativeSelectOption key={job.role} value={job.role}>
            {job.name ?? nameRole(job.role)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

/** Whom they're invited as, or null until enough is picked. */
function toInvited({
  classId,
  email,
  isForClass,
  isKnown,
  role,
  who,
}: {
  classId: string;
  /** Where the school knows somebody on its list. */
  email: string;
  isForClass: boolean;
  isKnown: boolean;
  role: string;
  who: string | null;
}): z.input<typeof inviteWhoAskedInput>["as"] | null {
  if (who === NEW) {
    const isPicked = role !== "" && (!isForClass || classId !== "");
    return isPicked ? { classId: isForClass ? classId : null, role } : null;
  }

  if (who === null || (!isKnown && !EMAIL.test(email))) {
    return null;
  }

  return { email: isKnown ? null : email, personId: who };
}

/** Who they are and where the invitation goes are the account's own, unless the school lists somebody by that name. */
export function InviteWhoAsked({
  ask,
  classes,
  jobs,
  onClose,
  schoolId,
}: {
  ask: WhoAsked;
  classes: readonly ClassChoice[];
  jobs: readonly JobChoice[];
  onClose: () => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const why = useRoleProblems();
  const { change, pending } = useChange();
  const first = jobs.find(({ role }) => role === FIRST_JOB) ?? jobs[0];
  const [role, setRole] = useState(first?.role ?? "");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const isForClass = jobs.find((job) => job.role === role)?.reach === "classes";
  const { alike, email, known, name } = ask;
  // An address the school wrote down says who it is. A name is only what somebody typed.
  const [who, setWho] = useState(known?.personId ?? (alike.length > 0 ? null : NEW));
  const [typed, setTyped] = useState("");
  const listed = known ? undefined : alike.find(({ personId }) => personId === who);
  const listedEmail = typed.trim();

  const invited = toInvited({
    classId,
    email: listedEmail,
    isForClass,
    isKnown: known !== null,
    role,
    who,
  });

  const sayJob = ({ classNames, roles }: WhoAsked["alike"][number]) =>
    [...roles.map((job) => job.name ?? nameRole(job.role)), ...classNames].join(" · ");

  const pickWho = (next: string) => {
    setWho(next);
    setTyped(alike.find(({ personId }) => personId === next)?.email ?? "");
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
      {listed && <KnownEmailField email={typed} name={listed.name} onEmail={setTyped} />}
      {who === NEW && <JobField jobs={jobs} onPick={setRole} role={role} />}
      {who === NEW && isForClass && (
        <ClassField classes={classes} classId={classId} onPick={setClassId} />
      )}
    </FormSheet>
  );
}
