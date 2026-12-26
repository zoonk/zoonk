"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { saveBroughtAction } from "@/lib/marks-actions";
import { getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type Cell } from "@zoonk/core/schools/marks/cell";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HowMade } from "./how-made";
import { MarkField, readField } from "./mark-field";
import { type GradeColumn, type GradeStudent, getCellScale } from "./sheet-view";

/** A term from before they came: what their last school gave, or nothing. */
function BroughtSheet({
  classSubjectId,
  mayChange,
  onClose,
  scale,
  student,
  termKey,
}: {
  classSubjectId: string;
  mayChange: boolean;
  onClose: () => void;
  scale: Scale;
  student: GradeStudent;
  termKey: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const value = student.terms[termKey]?.value ?? null;

  const saved =
    value !== null && scale.kind === "levels"
      ? (scale.levels.find((level) => level.value === value)?.key ?? "")
      : String(value ?? "");

  const [text, setText] = useState(saved);
  const typed = readField(scale, text);

  return (
    <FormSheet
      busy={pending}
      canSave={mayChange && typed !== null && text !== saved}
      onClose={onClose}
      onSubmit={() => {
        if (typed) {
          change(
            () =>
              saveBroughtAction({
                classSubjectId,
                enrollmentId: student.enrollmentId,
                termKey,
                typed,
              }),
            { onDone: onClose },
          );
        }
      }}
      title={student.name.full}
    >
      <MarkField
        label={t({
          description: "A result a student brings from the school they came from.",
          message: "From their last school",
        })}
        onChange={setText}
        scale={scale}
        text={text}
      />
    </FormSheet>
  );
}

/** How one student's result was made, with what a teacher can settle about a mark that isn't there. */
export function ResultSheet({
  classSubjectId,
  columns,
  grades,
  mayChange,
  onClose,
  onExcuse,
  scale,
  student,
  termKey,
  termName,
  value,
}: {
  classSubjectId: string;
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  mayChange: boolean;
  onClose: () => void;
  onExcuse: (columnId: string, cell: Cell) => void;
  scale: Scale;
  student: GradeStudent;
  termKey: string;
  termName: string;
  value: number | null;
}) {
  const t = useExtracted();
  const term = student.terms[termKey];

  if (term && term.where !== "here") {
    return (
      <BroughtSheet
        classSubjectId={classSubjectId}
        mayChange={mayChange}
        onClose={onClose}
        scale={scale}
        student={student}
        termKey={termKey}
      />
    );
  }

  const parts = [
    ...(term?.fromBefore ?? []).map((part) => ({
      ...part,
      key: part.id,
      scale: getCellScale({ grades, kind: part.kind, student, termKey }),
    })),
    ...columns.flatMap(({ id, kind, title, weight }) => {
      const cell = student.cells[id];

      return cell && cell.state !== "notOwed"
        ? [
            {
              action: mayChange && (
                <Button onClick={() => onExcuse(id, cell)} size="sm" variant="outline">
                  {t({
                    description: "A teacher says one missing mark isn't owed by this student.",
                    message: "Don’t count it",
                  })}
                </Button>
              ),
              cell,
              key: id,
              scale: getCellScale({ grades, kind, student, termKey }),
              title,
              weight,
            },
          ]
        : [];
    }),
  ];

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            <LearnLink href={getStudentPath(student.personId)}>{student.name.full}</LearnLink>
          </DrawerTitle>
          <DrawerDescription>{termName}</DrawerDescription>
        </SheetHeader>
        <DrawerContent>
          <HowMade parts={parts} scale={scale} value={value} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
