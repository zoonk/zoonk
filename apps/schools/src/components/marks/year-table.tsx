"use client";

import { getAttendancePath } from "@/lib/school-paths";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { ClipboardListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAddRecovery } from "./column-sheets";
import { MarkCell } from "./mark-cell";
import { ResultText } from "./mark-text";
import { MarksHead, MarksTable } from "./marks-table";
import { type GradeStudent, getTermScale, toSaved } from "./sheet-view";
import { toMarkKey, type useMarkSaver } from "./use-mark-saver";

/** Every term beside the year's own result, and the second exam for whoever takes one. */
export function YearTable({
  grades,
  mine,
  picker,
  save,
  students,
  words,
}: {
  grades: SeenGrades;
  picker: React.ReactNode;
  students: readonly GradeStudent[];
  words: Words;
} & ReturnType<typeof useMarkSaver>) {
  const locale = useAppLocale();
  const t = useExtracted();

  const {
    classId,
    classSubjectId,
    columns,
    hasRecovery,
    needsAttendance,
    languages,
    may,
    scales,
    terms,
  } = grades;

  const recovery = columns.find(({ isRecovery }) => isRecovery);

  const { add, pending } = useAddRecovery({ classSubjectId, termKey: terms.at(-1)?.key ?? "" });

  const isTaking = ({ cells, year }: GradeStudent) =>
    year?.outcome === "recovery" || (recovery && cells[recovery.id]?.isTyped);

  const needsRecovery =
    hasRecovery && !recovery && may.changeMarks && students.some((student) => isTaking(student));

  const outcomeWords: Partial<Record<string, string>> = {
    failed: words.stays,
    plan: words.plan,
    recovery: words.recovery,
  };

  const drawRecovery = (student: GradeStudent) => {
    const scale = scales[student.gradeKey] ?? null;
    const cell = recovery && student.cells[recovery.id];

    if (!recovery || !cell || !isTaking(student) || !isMarked(scale) || !may.changeMarks) {
      return null;
    }

    const place = { columnId: recovery.id, enrollmentId: student.enrollmentId };
    const saved = grades.students.find((one) => one.enrollmentId === student.enrollmentId);

    return (
      <MarkCell
        cell={cell}
        isFailed={mine.get(toMarkKey(place))?.isFailed ?? false}
        label={`${student.name.full}, ${words.recovery}`}
        name={toMarkKey(place)}
        onType={(typed) => save([{ ...place, typed, was: toSaved(saved?.cells[recovery.id]) }])}
        scale={scale}
      />
    );
  };

  return (
    <>
      <MarksTable
        head={
          <>
            {terms.map(({ key, name }) => (
              <MarksHead key={key}>{readName({ language: locale, languages, name })}</MarksHead>
            ))}
            {recovery && <MarksHead>{words.recovery}</MarksHead>}
            <MarksHead>{words.year}</MarksHead>
          </>
        }
        label={words.marks}
        picker={picker}
        students={students}
      >
        {(student) => {
          const scale = scales[student.gradeKey] ?? null;
          const outcome = student.year && outcomeWords[student.year.outcome];

          return (
            <>
              {terms.map(({ key }) => (
                <td className="px-2 text-end" key={key}>
                  <ResultText
                    scale={getTermScale({ scales, student, termKey: key })}
                    value={student.terms[key]?.value ?? null}
                  />
                </td>
              ))}
              {recovery && <td className="min-w-20 px-1 text-end">{drawRecovery(student)}</td>}
              <td className="px-2 text-end whitespace-nowrap">
                {outcome && <span className="text-muted-foreground me-3 text-xs">{outcome}</span>}
                <ResultText scale={scale} value={student.year?.value ?? null} />
              </td>
            </>
          );
        }}
      </MarksTable>
      {needsAttendance && (
        <LearnLink
          className="text-muted-foreground hover:text-foreground flex items-center gap-2 self-end text-sm"
          href={getAttendancePath(classId)}
        >
          <ClipboardListIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("The year waits for attendance")}
        </LearnLink>
      )}
      {needsRecovery && (
        <BottomBar>
          <EnterButton busy={pending} onClick={add}>
            {words.recovery}
          </EnterButton>
        </BottomBar>
      )}
    </>
  );
}
