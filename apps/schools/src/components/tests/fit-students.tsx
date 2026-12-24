"use client";

import { changeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { Switch } from "@zoonk/ui/components/switch";
import { Toggle } from "@zoonk/ui/components/toggle";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { Face } from "../class/face";
import { useTestReasons } from "./use-test-reasons";

type Student = TestPage["students"][number];

function FitSheet({
  assignmentId,
  mayBeShort,
  onClose,
  startId,
  students,
}: {
  assignmentId: string;
  mayBeShort: boolean;
  onClose: () => void;
  startId: string | null;
  students: readonly Student[];
}) {
  const t = useExtracted();
  const [shortId, largeId] = [useId(), useId()];
  const { change, pending } = useChange(useTestReasons());
  const [enrollmentId, setEnrollmentId] = useState(startId);
  const picked = students.find((student) => student.enrollmentId === enrollmentId);

  const [fit, setFit] = useState(picked?.fit ?? { isLarge: true, isShort: mayBeShort });
  const { isLarge, isShort } = fit;

  const free = students.filter((student) => student.fit === null);

  return (
    <FormSheet
      action={t({
        description: "[button] Closes a sheet, keeping what was picked.",
        message: "Done",
      })}
      busy={pending}
      canSave={enrollmentId !== null}
      onClose={onClose}
      onSubmit={() =>
        enrollmentId &&
        change(
          () =>
            changeTestAction({
              assignmentId,
              change: { enrollmentId, isLarge, isShort, kind: "fit" },
            }),
          { onDone: onClose },
        )
      }
      title={picked?.name.full ?? t("Who needs it another way?")}
    >
      {!startId && (
        <div aria-label={t("Students")} className="flex flex-wrap gap-2" role="group">
          {free.map((student) => (
            <Toggle
              key={student.enrollmentId}
              onPressedChange={() => setEnrollmentId(student.enrollmentId)}
              pressed={student.enrollmentId === enrollmentId}
              size="lg"
              variant="outline"
            >
              {student.name.short}
            </Toggle>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-4">
        <Field data-disabled={!mayBeShort || undefined} orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={shortId}>{t("Fewer questions")}</FieldLabel>
            {!mayBeShort && (
              <FieldDescription>{t("Everyone already gets fewer on a screen")}</FieldDescription>
            )}
          </FieldContent>
          <Switch
            checked={isShort && mayBeShort}
            disabled={!mayBeShort}
            id={shortId}
            onCheckedChange={(next) => setFit({ isLarge, isShort: next })}
          />
        </Field>
        <Field orientation="horizontal">
          <FieldLabel htmlFor={largeId}>{t("Larger print")}</FieldLabel>
          <Switch
            checked={isLarge}
            id={largeId}
            onCheckedChange={(next) => setFit({ isLarge: next, isShort })}
          />
        </Field>
      </div>
    </FormSheet>
  );
}

/** Students whose test is made another way, so it shows what they know. Only their teacher sees who. */
export function FitStudents({
  assignmentId,
  mayBeShort,
  students,
}: {
  assignmentId: string;
  /** False for a test that picks each student's questions by itself. */
  mayBeShort: boolean;
  students: readonly Student[];
}) {
  const t = useExtracted();
  const [open, setOpen] = useState<{ id: string | null } | null>(null);
  const fitted = students.filter(({ fit }) => fit !== null);

  const toWords = ({ fit }: Student) =>
    [fit?.isShort && mayBeShort && t("Fewer questions"), fit?.isLarge && t("Larger print")]
      .filter(Boolean)
      .join(" · ");

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium">{t("For some students")}</h2>
      {fitted.length > 0 && (
        <ul className="divide-border/60 flex flex-col divide-y">
          {fitted.map((student) => (
            <li key={student.enrollmentId}>
              <button
                className="focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-lg py-2.5 text-start outline-none focus-visible:ring-[3px]"
                onClick={() => setOpen({ id: student.enrollmentId })}
                type="button"
              >
                <Face initials={student.name.initials} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{student.name.short}</span>
                  <span className="text-muted-foreground text-sm">{toWords(student)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button
        className="self-start"
        disabled={fitted.length === students.length}
        onClick={() => setOpen({ id: null })}
        variant="outline"
      >
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "Picks a student.", message: "Student" })}
      </Button>
      {open && (
        <FitSheet
          assignmentId={assignmentId}
          mayBeShort={mayBeShort}
          onClose={() => setOpen(null)}
          startId={open.id}
          students={students}
        />
      )}
    </section>
  );
}
