"use client";

import { addStudentAction } from "@/lib/people-actions";
import { getStudentPath } from "@/lib/school-paths";
import { getSetupPath } from "@/lib/setup-paths";
import { useChange } from "@/lib/use-change";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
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
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { BriefcaseIcon, FileSpreadsheetIcon, PlusIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "./form-sheet";
import { usePersonReasons } from "./use-person-reasons";

type ClassChoice = { id: string; name: string };

function AddStudent({
  classes,
  onClose,
  open,
  school,
}: {
  classes: ClassChoice[];
  onClose: () => void;
  open: boolean;
  school: Pick<MySchool, "id" | "keepsRecords">;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const today = useIsoToday();
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState(today);

  return (
    <FormSheet
      action={t("Add")}
      busy={pending}
      canSave={givenName.trim() !== "" && classId !== ""}
      onClose={onClose}
      onSave={() =>
        change(
          () =>
            addStudentAction({
              classId,
              facts: { familyName: familyName.trim() || null, givenName },
              schoolId: school.id,
              startsOn,
            }),
          {
            onDone: ({ personId }) => {
              showSuccessToast(t("{name} is in", { name: givenName.trim() }));
              setGivenName("");
              setFamilyName("");
              onClose();

              // Their family, birth date and health are next, on the same enrollment form.
              if (school.keepsRecords) {
                router.push(getStudentPath(personId));
              }
            },
          },
        )
      }
      open={open}
      title={t("Add a student")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-given`}>{t("First name")}</FieldLabel>
        <Input
          autoComplete="off"
          id={`${id}-given`}
          onChange={(event) => setGivenName(event.target.value)}
          required
          value={givenName}
        />
      </Field>
      {school.keepsRecords && (
        <Field>
          <FieldLabel htmlFor={`${id}-family`}>{t("Last name")}</FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-family`}
            onChange={(event) => setFamilyName(event.target.value)}
            value={familyName}
          />
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-class`}>{t("Class")}</FieldLabel>
        <NativeSelect
          id={`${id}-class`}
          onChange={(event) => setClassId(event.target.value)}
          value={classId}
        >
          {classes.map((one) => (
            <NativeSelectOption key={one.id} value={one.id}>
              {one.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-day`}>{t("Starts")}</FieldLabel>
        <Input
          id={`${id}-day`}
          onChange={(event) => setStartsOn(event.target.value)}
          required
          type="date"
          value={startsOn}
        />
      </Field>
    </FormSheet>
  );
}

/** One more person, or a whole list again: who's here already isn't added twice. */
export function AddPeople({
  classes,
  mayInvite,
  school,
}: {
  classes: ClassChoice[];
  /** Whoever gives roles adds the staff too. */
  mayInvite: boolean;
  school: Pick<MySchool, "id" | "keepsRecords">;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button className="ms-auto" icon={<PlusIcon aria-hidden="true" />} variant="outline" />
          }
        >
          {t("Add people")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {classes.length > 0 && (
            <DropdownMenuItem onClick={() => setIsOpen(true)}>
              <UserPlusIcon aria-hidden="true" />
              {t("One student")}
            </DropdownMenuItem>
          )}
          {mayInvite && (
            <DropdownMenuItem render={<LearnLink href="/people/invite" />}>
              <BriefcaseIcon aria-hidden="true" />
              {t("Someone who works here")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<LearnLink href={getSetupPath(school.id, "people")} />}>
            <FileSpreadsheetIcon aria-hidden="true" />
            {t("A list")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AddStudent
        classes={classes}
        onClose={() => setIsOpen(false)}
        open={isOpen}
        school={school}
      />
    </>
  );
}
