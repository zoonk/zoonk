"use client";

import { addStudentAction } from "@/lib/people-actions";
import { getSetupPath } from "@/lib/setup-paths";
import { useChange } from "@/lib/use-change";
import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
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
import { FileSpreadsheetIcon, PlusIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { ClassFields, useClassPick } from "./class-fields";
import { FormSheet } from "./form-sheet";
import { usePersonReasons } from "./use-person-reasons";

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
  const today = useIsoToday();
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const pick = useClassPick({ classes });
  const [startsOn, setStartsOn] = useState(today);

  return (
    <FormSheet
      action={t("Add")}
      busy={pending}
      canSave={givenName.trim() !== "" && pick.isReady}
      onClose={onClose}
      onSave={() =>
        change(
          () =>
            addStudentAction({
              classId: pick.classId,
              facts: { familyName: familyName.trim() || null, givenName },
              gradeKey: pick.gradeKey,
              schoolId: school.id,
              startsOn,
            }),
          {
            onDone: () => {
              showSuccessToast(t("{name} is in", { name: givenName.trim() }));
              setGivenName("");
              setFamilyName("");
              onClose();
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
      <ClassFields classes={classes} pick={pick} />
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
  school,
}: {
  classes: ClassChoice[];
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
