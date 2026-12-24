"use client";

import { closeClassYearAction } from "@/lib/marks-actions";
import { getCouncilPath, getGradesPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type ClassPapers } from "@zoonk/core/schools/marks/get-marks";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintArea } from "@zoonk/print/print-area";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { ChevronLeftIcon, ChevronRightIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { NoPapers } from "./no-papers";
import { ReportPaper } from "./paper-view";
import { PickList } from "./pick-list";
import { PrintSheet } from "./print-sheet";

const WHOLE_YEAR = "";
/** A class's report cards as they print, one at a time, and what's left before its year is closed. */
export function PapersScreen({
  allClassIds,
  papers,
  words,
}: {
  /** Every class of the school, for whoever prints them all. */
  allClassIds: readonly string[];
  papers: ClassPapers;
  /** In the reader's language, while the paper stays in the school's. */
  words: Words;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { classId, closedTerms, facts, year } = papers;
  const { className, languages, students, template, terms } = facts;

  const { change, pending } = useChange({
    missing: t("Some marks or attendance are still missing."),
    toDecide: t("Some students still need a decision."),
  });

  const lastClosed = terms.findLast(({ key }) => closedTerms.includes(key))?.key;
  const isYearly = template.every === "year";
  const [termKey, setTermKey] = useState(isYearly ? WHOLE_YEAR : (lastClosed ?? WHOLE_YEAR));
  const [index, setIndex] = useState(0);
  const [isPrinting, setIsPrinting] = useState(false);
  const student = students[index];
  const back = { href: getGradesPath({ classId }), label: className };
  const isWholeYear = closedTerms.length === terms.length;

  if (!student) {
    return (
      <PlaceChildPage back={back} title={words.reportCard}>
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      </PlaceChildPage>
    );
  }

  if (
    students.every(({ subjects }) => subjects.every((one) => Object.keys(one.terms).length === 0))
  ) {
    return (
      <PlaceChildPage back={back} title={words.reportCard}>
        <NoPapers classId={classId} label={words.marks} />
      </PlaceChildPage>
    );
  }

  const step = (by: number) => setIndex((index + by + students.length) % students.length);

  return (
    <PlaceChildPage
      actions={
        <Button
          aria-haspopup="dialog"
          onClick={() => setIsPrinting(true)}
          size="bar"
          variant="outline"
        >
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "[button] Prints report cards.", message: "Print" })}
        </Button>
      }
      back={back}
      bar={
        year.mayClose &&
        !year.isClosed &&
        isWholeYear &&
        (year.toDecide > 0 || year.waiting === 0) && (
          <BottomBar>
            {year.toDecide > 0 ? (
              <EnterLink href={getCouncilPath(classId)}>
                {t(
                  "{count, plural, one {Decide about # student} other {Decide about # students}}",
                  { count: year.toDecide },
                )}
              </EnterLink>
            ) : (
              <EnterButton
                busy={pending}
                onClick={() => change(() => closeClassYearAction({ classId }))}
              >
                {t({
                  description: "Writes down who passed the year in one class, for good.",
                  message: "Close the year",
                })}
              </EnterButton>
            )}
          </BottomBar>
        )
      }
      readout={
        !isYearly && (
          <NativeSelect
            aria-label={words.term}
            onChange={({ target: { value } }) => setTermKey(value)}
            size="sm"
            value={termKey}
          >
            {terms.map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {readName({ language: locale, languages, name })}
              </NativeSelectOption>
            ))}
            <NativeSelectOption value={WHOLE_YEAR}>{words.year}</NativeSelectOption>
          </NativeSelect>
        )
      }
      title={words.reportCard}
    >
      <PickList
        current={student.enrollmentId}
        label={t("Students")}
        onPick={(id) => setIndex(students.findIndex((one) => one.enrollmentId === id))}
        people={students.map(({ enrollmentId, name }) => ({
          id: enrollmentId,
          isDone: false,
          name,
        }))}
      >
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <Button
            aria-label={t("Previous student")}
            icon={<ChevronLeftIcon aria-hidden="true" />}
            onClick={() => step(-1)}
            size="icon-bar"
            variant="outline"
          />
          <span className="min-w-0 truncate text-sm font-medium">{student.name}</span>
          <Button
            aria-label={t("Next student")}
            icon={<ChevronRightIcon aria-hidden="true" />}
            onClick={() => step(1)}
            size="icon-bar"
            variant="outline"
          />
        </div>
        <PrintArea key={`${student.enrollmentId}:${termKey}`} onScreen="paper">
          <ReportPaper
            facts={facts}
            student={student}
            termKey={termKey === WHOLE_YEAR ? null : termKey}
          />
        </PrintArea>
      </PickList>
      {isPrinting && (
        <PrintSheet
          allClassIds={allClassIds}
          classId={classId}
          className={className}
          name={student.name}
          onClose={() => setIsPrinting(false)}
          termKey={termKey}
        />
      )}
    </PlaceChildPage>
  );
}
