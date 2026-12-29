"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { addStudentAction } from "@/lib/people-actions";
import { getStudentPath } from "@/lib/school-paths";
import { getSetupPath } from "@/lib/setup-paths";
import { useChange } from "@/lib/use-change";
import { type LastImport } from "@zoonk/core/schools/imports/see-import";
import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { useTodayInZone } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { FileSpreadsheetIcon, PlusIcon, UndoIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassFields, useClassPick } from "./class-fields";
import { NameFields } from "./name-fields";
import { UndoImport } from "./undo-import";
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
  school: Pick<MySchool, "id" | "keepsRecords" | "timeZone">;
}) {
  const t = useExtracted();
  const router = useRouter();
  const today = useTodayInZone(school.timeZone);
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
      onSubmit={() =>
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
      <NameFields
        family={school.keepsRecords ? { onChange: setFamilyName, value: familyName } : null}
        given={{ onChange: setGivenName, value: givenName }}
      />
      <ClassFields classes={classes} pick={pick} />
      <TextField label={t("Starts")} onChange={setStartsOn} required type="date" value={startsOn} />
    </FormSheet>
  );
}

/** One more student, or a whole list again: who's here already isn't added twice. The last one can be taken back. */
export function AddPeople({
  classes,
  last,
  school,
}: {
  classes: ClassChoice[];
  last: LastImport | null;
  school: Pick<MySchool, "id" | "keepsRecords" | "timeZone">;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState<"student" | "undo" | null>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              icon={<PlusIcon aria-hidden="true" />}
              size="lg"
              type="button"
              variant="outline"
            />
          }
        >
          {t("Add students")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {classes.length > 0 && (
            <DropdownMenuItem onClick={() => setOpen("student")}>
              <UserPlusIcon aria-hidden="true" />
              {t("One student")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<LearnLink href={getSetupPath(school.id, "people")} />}>
            <FileSpreadsheetIcon aria-hidden="true" />
            {t("A list")}
          </DropdownMenuItem>
          {last && (
            <DropdownMenuItem onClick={() => setOpen("undo")}>
              <UndoIcon aria-hidden="true" />
              {t("Take the last list back")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AddStudent
        classes={classes}
        onClose={() => setOpen(null)}
        open={open === "student"}
        school={school}
      />
      {last && (
        <UndoImport
          last={last}
          onClose={() => setOpen(null)}
          open={open === "undo"}
          schoolId={school.id}
        />
      )}
    </>
  );
}
