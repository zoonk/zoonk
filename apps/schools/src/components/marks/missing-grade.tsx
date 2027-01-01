"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Pager } from "@/components/look/pager";
import { askForMissingAction } from "@/lib/marks-actions";
import { getCheckPath } from "@/lib/school-paths";
import { sendMarks } from "@/lib/send-marks";
import { useChange } from "@/lib/use-change";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MarkField, readField } from "./mark-field";
import { type GradeColumn, type GradeStudent, getCellScale, toSaved } from "./sheet-view";

type Gap = { column: GradeColumn; student: GradeStudent };

export function missingGrades({
  columns,
  students,
  termKey,
}: {
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
  termKey: string;
}) {
  return columns.flatMap((column) =>
    students
      .filter(({ cells, terms }) => {
        const state = cells[column.id]?.state;
        return !terms[termKey]?.isClosed && (state === "missing" || state === "toCheck");
      })
      .map((student) => ({ column, student })),
  );
}

export function MissingGrade({
  gap: { column, student },
  grades,
  onClose,
  onNext,
  current,
  of,
}: {
  gap: Gap;
  grades: SeenGrades;
  onClose: () => void;
  onNext: () => void;
  current: number;
  of: number;
}) {
  const t = useExtracted();
  const [text, setText] = useState("");
  const [excuse, setExcuse] = useState(false);
  const [isWrong, setIsWrong] = useState(false);
  const { change, pending } = useChange();
  const { enrollmentId, personId, name } = student;
  const { classSubjectId } = grades;
  const scale = getCellScale({ grades, kind: column.kind, student, termKey: column.termKey });
  const cell = student.cells[column.id];

  if (!isMarked(scale) || !cell) {
    return null;
  }

  const typed = excuse ? { is: "excused" as const } : readField(scale, text);

  const save = () => {
    if (!typed || typed.is === "blank") {
      return;
    }

    const mark = { columnId: column.id, enrollmentId, typed, was: toSaved(cell) };

    change(
      async () => (await sendMarks({ classSubjectId, marks: [mark] })) ?? { status: "failed" },
      {
        onDone: ({ changedMeanwhile }) => {
          if (changedMeanwhile.length > 0) {
            showErrorToast(t("Someone else just changed it. Open it again."));
            onClose();
          } else if (of === 1) {
            onClose();
          } else {
            onNext();
          }
        },
      },
    );
  };

  /** The arrow never loses what was typed: a grade is saved, and what isn't one yet stays to be put right. */
  const goOn = () => {
    if (pending) {
      return;
    }

    if (!typed) {
      setIsWrong(true);
    } else if (typed.is === "blank") {
      onNext();
    } else {
      save();
    }
  };

  const label = of === 1 ? t("Save") : t("Save and next");

  return (
    <FormSheet
      title={excuse ? t("Leave this grade out?") : column.title}
      onClose={onClose}
      busy={pending}
      action={excuse ? t("Don’t count it") : label}
      canSave={typed?.is === "mark" || excuse}
      onSubmit={save}
      beside={
        excuse ? (
          <Button variant="outline" type="button" onClick={() => setExcuse(false)}>
            {t("Cancel")}
          </Button>
        ) : null
      }
    >
      <div className="flex items-center gap-3">
        <PersonFace isNamed person={{ id: personId, name: name.full }} size={48} />
        <strong className="grow">{name.full}</strong>
        {!excuse && <Pager current={current} of={of} open={{ onClick: goOn }} />}
      </div>
      {excuse ? (
        <p>{t("{title} won’t count toward the result.", { title: column.title })}</p>
      ) : (
        <>
          <MarkField
            label={
              scale.kind === "number" ? t("Out of {max, number}", { max: scale.max }) : t("Grade")
            }
            isWrong={isWrong}
            scale={scale}
            text={text}
            onChange={(next) => {
              setText(next);
              setIsWrong(false);
            }}
          />
          {cell.state === "toCheck" && column.assignmentId && (
            <LearnLink
              className={buttonVariants({ variant: "outline" })}
              href={getCheckPath(column.assignmentId, personId)}
            >
              {t("Check work")}
            </LearnLink>
          )}
          <Button type="button" variant="ghost" onClick={() => setExcuse(true)}>
            {t("Doesn’t count")}
          </Button>
          {column.kind === "byHand" && !cell.isAsked && grades.may.giveWork && (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                change(
                  () =>
                    askForMissingAction({
                      classSubjectId,
                      columnId: column.id,
                      enrollmentIds: [enrollmentId],
                    }),
                  { onDone: () => showSuccessToast(t("It’s on their Today to hand in")) },
                )
              }
            >
              {t("Ask {name} for it", { name: name.short })}
            </Button>
          )}
        </>
      )}
    </FormSheet>
  );
}
