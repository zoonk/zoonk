"use client";

import { getReportsPath } from "@/lib/school-paths";
import { type ClassPapers } from "@zoonk/core/schools/marks/get-marks";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintArea } from "@zoonk/print/print-area";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { ChevronLeftIcon, ChevronRightIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { NoPapers } from "./no-papers";
import { ReportPaper } from "./paper-view";
import { PickList } from "./pick-list";
import { PrintSheet } from "./print-sheet";
import { TalkFirst } from "./talk-first";
import { YearBar } from "./year-bar";
import { YearLeft } from "./year-left";

const WHOLE_YEAR = "";

function paperTerm({ papers, firstTerm }: { papers: ClassPapers; firstTerm?: string }) {
  const { students, template, terms } = papers.facts;
  const isYearly = template.every === "year";

  // One teacher's grades are there to print before the others close theirs. A term nobody closed has no card.
  const withGrades = terms.filter(({ key }) =>
    students.some(({ subjects }) => subjects.some((one) => one.terms[key])),
  );

  const lastWithGrades = withGrades.at(-1);

  const first = isYearly || papers.year.isClosed ? WHOLE_YEAR : (lastWithGrades?.key ?? WHOLE_YEAR);

  const termKey =
    !isYearly && withGrades.some((term) => term.key === firstTerm) ? (firstTerm ?? first) : first;

  return { isYearly, termKey, withGrades };
}

/** A class's report cards as they print, one at a time, and what's left before its year is closed. */
export function PapersScreen({
  allClassIds,
  firstTerm,
  firstPersonId,
  papers,
  words,
}: {
  /** Every class of the school, for whoever prints them all. */
  allClassIds: readonly string[];
  /** Whose is shown first. */
  firstTerm?: string;
  firstPersonId?: string;
  papers: ClassPapers;
  /** In the reader's language, while the paper stays in the school's. */
  words: Words;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { classId, facts } = papers;
  const { className, languages, students } = facts;

  const { withGrades, isYearly, termKey: first } = paperTerm({ firstTerm, papers });
  const [picked, setPicked] = useState<string | null>(null);
  const termKey = picked ?? first;

  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      students.findIndex(({ personId }) => personId === firstPersonId),
    ),
  );

  const [isPrinting, setIsPrinting] = useState(false);
  const student = students[index];
  const back = { href: getReportsPath({ classId, termKey: firstTerm }), label: t("Report cards") };
  const isWholeYear = termKey === WHOLE_YEAR;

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
        {papers.year.left ? (
          <YearLeft papers={papers} words={words} />
        ) : (
          <NoPapers classId={classId} label={words.marks} />
        )}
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
          {t({ description: "Prints report cards.", message: "Print" })}
        </Button>
      }
      back={back}
      bar={<YearBar onReview={isWholeYear ? null : () => setPicked(WHOLE_YEAR)} papers={papers} />}
      action={
        !isYearly && (
          <NativeSelect
            aria-label={words.term}
            onChange={({ target: { value } }) => setPicked(value)}
            size="sm"
            value={termKey}
          >
            {withGrades.map(({ key, name }) => (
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
      <YearLeft papers={papers} words={words} />
      {isWholeYear && papers.year.mayClose && papers.year.isClosed && (
        <TalkFirst
          onPick={(id) => setIndex(students.findIndex((one) => one.enrollmentId === id))}
          students={students.filter(({ enrollmentId }) =>
            papers.year.toTalkTo.includes(enrollmentId),
          )}
        />
      )}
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
          choices={[
            { classIds: null, label: student.name },
            { classIds: [classId], label: className },
            ...(allClassIds.length > 1
              ? [{ classIds: allClassIds, label: t("Whole school") }]
              : []),
          ]}
          firstChoice={1}
          onClose={() => setIsPrinting(false)}
          path="/api/papers"
          termKey={termKey}
        />
      )}
    </PlaceChildPage>
  );
}
