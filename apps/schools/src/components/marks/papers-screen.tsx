"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { closeClassYearAction } from "@/lib/marks-actions";
import { getCouncilPath, getGradesPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type ClassPapers } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintArea } from "@zoonk/print/print-area";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { ChevronLeftIcon, ChevronRightIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ReportPaper } from "./paper-view";
import { PickList } from "./pick-list";

const WHOLE_YEAR = "";
const MISSING_HEADER = "x-zoonk-missing";

type Which = "all" | "class" | "one";

async function savePdf({ name, url }: { name: string; url: string }): Promise<string> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`The papers answered ${response.status}`);
  }

  const file = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = file;
  link.download = name;
  link.click();
  URL.revokeObjectURL(file);

  return decodeURIComponent(response.headers.get(MISSING_HEADER) ?? "");
}

/** One card in the browser's own window, or a class or the whole school as one file for the printer. */
function PrintSheet({
  allClassIds,
  classId,
  className,
  name,
  onClose,
  termKey,
}: {
  allClassIds: readonly string[];
  classId: string;
  className: string;
  name: string;
  onClose: () => void;
  termKey: string;
}) {
  const t = useExtracted();
  const [which, setWhich] = useState<Which>("class");
  const [sides, setSides] = useState<"1" | "2">("1");
  const [isMaking, setIsMaking] = useState(false);

  const print = async () => {
    if (which === "one") {
      // The card on the page is the one thing the print window takes.
      globalThis.print();
      onClose();
      return;
    }

    setIsMaking(true);
    const classIds = which === "all" ? allClassIds : [classId];

    const query = new URLSearchParams([
      ...classIds.map((id): [string, string] => ["class", id]),
      ["sides", sides],
      ...(termKey ? [["term", termKey] as [string, string]] : []),
    ]);

    const { data: missing } = await safeAsync(() =>
      savePdf({
        name: `${which === "all" ? t("Whole school") : className}.pdf`,
        url: `/api/papers?${query.toString()}`,
      }),
    );

    setIsMaking(false);

    if (missing === null) {
      showErrorToast(t("The file wasn’t made. Try again."));
      return;
    }

    onClose();

    if (missing) {
      showErrorToast(
        t({
          description: "Names of students whose report card couldn't be drawn, out of a class.",
          message: "Not in the file: {names}. Print them one by one.",
          values: { names: missing },
        }),
      );
    }
  };

  return (
    <FormSheet
      action={t({ description: "[button] Prints report cards.", message: "Print" })}
      busy={isMaking}
      onClose={onClose}
      onSubmit={() => void print()}
      title={t({ description: "[button] Prints report cards.", message: "Print" })}
    >
      <ChoiceRows
        choices={[
          { label: name, value: "one" },
          { label: className, value: "class" },
          ...(allClassIds.length > 1 ? [{ label: t("Whole school"), value: "all" as const }] : []),
        ]}
        label={t({ description: "Whose report cards are printed.", message: "Whose?" })}
        onChange={setWhich}
        value={which}
      />
      {which !== "one" && (
        <ChoiceRows
          choices={[
            {
              label: t({
                description: "How a printer uses paper: one side of each sheet.",
                message: "One side of the paper",
              }),
              value: "1",
            },
            {
              label: t({
                description: "How a printer uses paper: both sides of each sheet.",
                message: "Both sides",
              }),
              value: "2",
            },
          ]}
          label={t("Your printer prints on")}
          onChange={setSides}
          value={sides}
        />
      )}
    </FormSheet>
  );
}

/** A class's report cards as they print, one at a time, and what's left before its year is closed. */
export function PapersScreen({
  allClassIds,
  papers,
}: {
  /** Every class of the school, for whoever prints them all. */
  allClassIds: readonly string[];
  papers: ClassPapers;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { classId, closedTerms, facts, year } = papers;
  const { className, languages, students, template, terms, words } = facts;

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
                  description: "[button] Writes down who passed the year in one class, for good.",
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
