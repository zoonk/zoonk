"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { giveRoleAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { splitName } from "@zoonk/core/schools/people/split-name";
import { type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FindPerson } from "./find-person";
import { useRoleProblems } from "./use-role-problems";

/** `id` is null for someone new here. */
type Picked = { id: string | null; name: string };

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

/** Gives a role to one of the staff, or to someone new, for what the role is about. Asks which when there are more. */
export function GiveRoleSheet({
  classes,
  onClose,
  roles,
  schoolId,
  title,
}: {
  classes: readonly ClassChoice[];
  onClose: () => void;
  roles: readonly RoleChoice[];
  schoolId: string;
  title: string;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const why = useRoleProblems();
  const { change, pending } = useChange();
  const [person, setPerson] = useState<Picked | null>(null);
  const [student, setStudent] = useState<Picked | null>(null);
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [endsOn, setEndsOn] = useState("");
  const [picked, setPicked] = useState(roles[0]);
  const reach = picked?.reach;

  const isFor =
    reach === "school" || (reach === "classes" ? classId !== "" : student?.id !== undefined);

  function give() {
    if (!person || !picked) {
      return;
    }

    const who = person.id ? { personId: person.id } : splitName(person.name);

    change(
      () =>
        giveRoleAction({
          classId: reach === "classes" ? classId : null,
          endsOn: endsOn || null,
          role: picked.role,
          schoolId,
          studentId: reach === "students" ? (student?.id ?? null) : null,
          who,
        }),
      {
        onDone: () => {
          onClose();
          router.refresh();
        },
        why,
      },
    );
  }

  return (
    <FormSheet
      action={t({ description: "Gives someone a role.", message: "Add" })}
      busy={pending}
      canSave={person !== null && isFor}
      onClose={onClose}
      onSubmit={give}
      title={title}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-who`}>{t("Who?")}</FieldLabel>
        {person ? (
          <PickedPerson onClear={() => setPerson(null)} person={person} />
        ) : (
          <FindPerson
            id={`${id}-who`}
            kind="staff"
            onNew={(name) => setPerson({ id: null, name })}
            onPick={setPerson}
            schoolId={schoolId}
          />
        )}
      </Field>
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
            {roles.map(({ name, role }) => (
              <NativeSelectOption key={role} value={role}>
                {name}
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
        <Field>
          <FieldLabel htmlFor={`${id}-student`}>{t("Which student?")}</FieldLabel>
          {student ? (
            <PickedPerson onClear={() => setStudent(null)} person={student} />
          ) : (
            <FindPerson
              id={`${id}-student`}
              kind="students"
              onPick={setStudent}
              schoolId={schoolId}
            />
          )}
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-end`}>
          {t({
            description: "Until when someone has a role at a school. It can be left empty.",
            message: "Last day, if it ends",
          })}
        </FieldLabel>
        <Input
          id={`${id}-end`}
          onChange={(event) => setEndsOn(event.target.value)}
          type="date"
          value={endsOn}
        />
      </Field>
    </FormSheet>
  );
}
