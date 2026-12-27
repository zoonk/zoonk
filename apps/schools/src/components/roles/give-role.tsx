"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { giveJobAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useSentKey } from "@/lib/use-sent-key";
import { splitName } from "@zoonk/core/schools/people/split-name";
import { type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useSaySent } from "../invite/use-say-sent";
import { FindPerson } from "./find-person";
import { useRoleProblems } from "./use-role-problems";

type Picked = { id: string; name: string };

export type ClassChoice = { id: string; name: string };

export type RoleChoice = { name: string; reach: RoleReach; role: string };

function PickedPerson({ onClear, person }: { onClear: () => void; person: Picked }) {
  const t = useExtracted();

  return (
    <div className="bg-muted/60 flex min-h-11 items-center justify-between rounded-lg ps-3">
      <span className="min-w-0 truncate text-sm font-medium">{person.name}</span>
      <Button
        aria-label={t("Pick someone else")}
        onClick={onClear}
        size="icon-lg"
        type="button"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Somebody found by their name, or what was typed of it. */
function PersonField({
  kind,
  label,
  onPick,
  onType,
  person,
  query,
  schoolId,
}: Omit<React.ComponentProps<typeof FindPerson>, "id" | "onPick"> & {
  label: string;
  onPick: (person: Picked | null) => void;
  person: Picked | null;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {person ? (
        <PickedPerson onClear={() => onPick(null)} person={person} />
      ) : (
        <FindPerson
          id={id}
          kind={kind}
          onPick={onPick}
          onType={onType}
          query={query}
          schoolId={schoolId}
        />
      )}
    </Field>
  );
}

/**
 * Gives a role to one of the staff, or to whoever's name was typed, for what the role is about. Asks which when
 * there are more. With `invites`, their invitation goes out too.
 */
export function GiveRoleSheet({
  classes,
  invites = false,
  onClose,
  roles,
  schoolId,
  title,
}: {
  classes: readonly ClassChoice[];
  invites?: boolean;
  onClose: () => void;
  roles: readonly RoleChoice[];
  schoolId: string;
  title: string;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const why = useRoleProblems();
  const saySent = useSaySent();
  const { change, pending } = useChange();
  const keyOf = useSentKey();
  const [person, setPerson] = useState<Picked | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [student, setStudent] = useState<Picked | null>(null);
  const [studentName, setStudentName] = useState("");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [endsOn, setEndsOn] = useState("");
  const [picked, setPicked] = useState(roles[0]);
  const reach = picked?.reach;

  const isFor =
    reach === "school" || (reach === "classes" ? classId !== "" : student?.id !== undefined);

  function give() {
    if (!picked) {
      return;
    }

    const role = {
      classId: reach === "classes" ? classId : null,
      endsOn: endsOn || null,
      role: picked.role,
      schoolId,
      studentId: reach === "students" ? (student?.id ?? null) : null,
      who: person ? { personId: person.id } : splitName(name),
    };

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
      canSave={(person !== null || name.trim() !== "") && isFor}
      onClose={onClose}
      onSubmit={give}
      title={title}
    >
      <PersonField
        kind="staff"
        label={t("Who?")}
        onPick={setPerson}
        onType={setName}
        person={person}
        query={name}
        schoolId={schoolId}
      />
      {invites && (
        <TextField
          autoComplete="off"
          label={t({ description: "An empty box for an email address.", message: "Email" })}
          onChange={setEmail}
          type="email"
          value={email}
        />
      )}
      {roles.length > 1 && (
        <Field>
          <FieldLabel htmlFor={`${id}-role`}>{t("What do they do?")}</FieldLabel>
          <NativeSelect
            id={`${id}-role`}
            onChange={(event) =>
              setPicked(roles.find(({ role }) => role === event.target.value) ?? picked)
            }
            value={picked?.role}
          >
            {roles.map((one) => (
              <NativeSelectOption key={one.role} value={one.role}>
                {one.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {reach === "classes" && (
        <Field>
          <FieldLabel htmlFor={`${id}-class`}>{t("Which class?")}</FieldLabel>
          <NativeSelect
            id={`${id}-class`}
            onChange={(event) => setClassId(event.target.value)}
            value={classId}
          >
            {classes.map((choice) => (
              <NativeSelectOption key={choice.id} value={choice.id}>
                {choice.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {reach === "students" && (
        <PersonField
          kind="students"
          label={t("Which student?")}
          onPick={setStudent}
          onType={setStudentName}
          person={student}
          query={studentName}
          schoolId={schoolId}
        />
      )}
      {!invites && (
        <TextField
          label={t({
            description: "Until when someone has a role at a school. It can be left empty.",
            message: "Last day, if it ends",
          })}
          onChange={setEndsOn}
          type="date"
          value={endsOn}
        />
      )}
    </FormSheet>
  );
}
