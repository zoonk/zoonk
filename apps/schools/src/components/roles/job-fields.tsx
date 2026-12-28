"use client";

import { TeachingField } from "@/components/teaching/teaching-field";
import { type TeachingGroup, addGroup, toPlaces } from "@/components/teaching/teaching-groups";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { PersonField, type Picked } from "./person-field";

export type RoleChoice = { name: string; reach: RoleReach; role: string };

/** The job, and what it's for: subjects and classes, one student, or the whole school. */
export function useJob({
  choices,
  roles,
}: {
  choices: readonly TeachingChoice[];
  roles: readonly RoleChoice[];
}) {
  const [picked, setPicked] = useState(roles[0]);
  const [groups, setGroups] = useState<readonly TeachingGroup[]>(() => [addGroup()]);
  const [student, setStudent] = useState<Picked | null>(null);
  const reach = picked?.reach;
  const places = reach === "classes" ? toPlaces(choices, groups) : [];

  const isReady =
    picked !== undefined && places !== null && (reach !== "students" || student !== null);

  return {
    groups,
    job: isReady && {
      places,
      role: picked.role,
      studentId: reach === "students" ? (student?.id ?? null) : null,
    },
    pick: (role: string) => setPicked(roles.find((one) => one.role === role) ?? picked),
    picked,
    setGroups,
    setStudent,
    student,
  };
}

export function JobFields({
  choices,
  roles,
  schoolId,
  state: { groups, pick, picked, setGroups, setStudent, student },
}: {
  choices: readonly TeachingChoice[];
  roles: readonly RoleChoice[];
  schoolId: string;
  state: ReturnType<typeof useJob>;
}) {
  const t = useExtracted();
  const id = useId();
  const [studentName, setStudentName] = useState("");

  return (
    <>
      {roles.length > 1 && (
        <Field>
          <FieldLabel htmlFor={id}>{t("What do they do?")}</FieldLabel>
          <NativeSelect id={id} onChange={(event) => pick(event.target.value)} value={picked?.role}>
            {roles.map(({ name, role }) => (
              <NativeSelectOption key={role} value={role}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {picked?.reach === "classes" && (
        <TeachingField choices={choices} groups={groups} onChange={setGroups} />
      )}
      {picked?.reach === "students" && (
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
    </>
  );
}
