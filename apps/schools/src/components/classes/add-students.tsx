"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { addStudentsAction } from "@/lib/class-actions";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassView } from "./class-setup-view";
import { NOBODY, NamesField, areGradesPicked } from "./names-field";

type Props = { schoolClass: Pick<ClassView, "gradeKeys" | "grades" | "id"> };

function StudentsSheet({
  onClose,
  schoolClass: { gradeKeys, grades, id },
}: Props & { onClose: () => void }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [students, setStudents] = useState(NOBODY);

  return (
    <FormSheet
      action={t({ description: "Puts more students in a class.", message: "Add" })}
      busy={pending}
      canSave={students.names.trim() !== "" && areGradesPicked(students, gradeKeys)}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            addStudentsAction({ classId: id, grades: students.grades, students: students.names }),
          { onDone: onClose },
        )
      }
      title={t("Add students")}
    >
      <NamesField
        classGrades={grades.filter(({ key }) => gradeKeys.includes(key))}
        onChange={setStudents}
        value={students}
      />
    </FormSheet>
  );
}

/** More students for a class whose names come from a box. */
export function AddStudents({ isMain = false, schoolClass }: Props & { isMain?: boolean }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {isMain ? (
        <EnterButton onClick={() => setIsOpen(true)} size="lg">
          {t("Add students")}
        </EnterButton>
      ) : (
        <Button
          aria-label={t("Add students")}
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setIsOpen(true)}
          size="bar"
          variant="outline"
        >
          <span className="max-sm:sr-only">
            {t({ description: "Puts more students in a class.", message: "Add" })}
          </span>
        </Button>
      )}
      {isOpen && <StudentsSheet onClose={() => setIsOpen(false)} schoolClass={schoolClass} />}
    </>
  );
}
