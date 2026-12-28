"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { giveJobAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useSentKey } from "@/lib/use-sent-key";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { splitName } from "@zoonk/core/schools/people/split-name";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useSaySent } from "../invite/use-say-sent";
import { JobFields, type RoleChoice, useJob } from "./job-fields";
import { PersonField, type Picked } from "./person-field";
import { useRoleProblems } from "./use-role-problems";

/** Somebody new to the staff, with what they do and their invitation. Without an email they get a code on paper. */
export function InviteStaffSheet({
  choices,
  onClose,
  roles,
  schoolId,
}: {
  choices: readonly TeachingChoice[];
  onClose: () => void;
  roles: readonly RoleChoice[];
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const why = useRoleProblems();
  const saySent = useSaySent();
  const { change, pending } = useChange();
  const keyOf = useSentKey();
  const [person, setPerson] = useState<Picked | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const state = useJob({ choices, roles });
  const { job } = state;
  const isNamed = person !== null || name.trim() !== "";

  function invite() {
    if (!job) {
      return;
    }

    const role = { ...job, schoolId, who: person ? { personId: person.id } : splitName(name) };
    // Another address is still for the same person.
    const key = keyOf(role);

    change(() => giveJobAction({ email: email.trim() || null, key, role }), {
      onDone: (done) => {
        saySent(done);
        onClose();
        router.refresh();
      },
      why,
    });
  }

  return (
    <FormSheet
      action={
        email.trim()
          ? t({ description: "Opens the page that lets staff and families in.", message: "Invite" })
          : t({ description: "Gives someone a role.", message: "Add" })
      }
      busy={pending}
      canSave={isNamed && job !== false}
      onClose={onClose}
      onSubmit={invite}
      title={t("Invite someone who works here")}
    >
      <PersonField
        kind="staff"
        label={t({
          description: "[profile-or-buddy-name] What a person, a class or a role is called.",
          message: "Name",
        })}
        onPick={setPerson}
        onType={setName}
        person={person}
        query={name}
        schoolId={schoolId}
      />
      <TextField
        autoComplete="off"
        label={t({ description: "An empty box for an email address.", message: "Email" })}
        onChange={setEmail}
        type="email"
        value={email}
      />
      <JobFields choices={choices} roles={roles} schoolId={schoolId} state={state} />
    </FormSheet>
  );
}

/** One more thing somebody already here does. */
export function GiveRoleSheet({
  choices,
  onClose,
  personId,
  roles,
  schoolId,
}: {
  choices: readonly TeachingChoice[];
  onClose: () => void;
  personId: string;
  roles: readonly RoleChoice[];
  schoolId: string;
}) {
  const t = useExtracted();
  const why = useRoleProblems();
  const { change, pending } = useChange();
  const keyOf = useSentKey();
  const [endsOn, setEndsOn] = useState("");
  const state = useJob({ choices, roles });
  const { job } = state;

  function give() {
    if (job) {
      const role = { ...job, endsOn: endsOn || null, schoolId, who: { personId } };

      change(() => giveJobAction({ email: null, key: keyOf(role), role }), {
        onDone: onClose,
        why,
      });
    }
  }

  return (
    <FormSheet
      action={t({ description: "Gives someone a role.", message: "Add" })}
      busy={pending}
      canSave={job !== false}
      onClose={onClose}
      onSubmit={give}
      title={t({ description: "Gives one of the staff one more job.", message: "Add another job" })}
    >
      <JobFields choices={choices} roles={roles} schoolId={schoolId} state={state} />
      <TextField
        label={t({
          description: "Until when someone has a role at a school. It can be left empty.",
          message: "Last day, if it ends",
        })}
        onChange={setEndsOn}
        type="date"
        value={endsOn}
      />
    </FormSheet>
  );
}
