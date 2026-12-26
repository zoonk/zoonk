"use client";

import { WHOLE_YEAR } from "@zoonk/core/schools/diary/whole-year";
import { type SkillToGrade } from "@zoonk/core/schools/marks/get-marks";
import { type PackedGrades, unpackGrades } from "@zoonk/core/schools/marks/pack-grades";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useMemo, useRef, useState } from "react";
import { GradesBar } from "./grades-bar";
import { applyMine, findFirstMissing } from "./sheet-view";
import { TermSheets } from "./term-sheets";
import { type OpenedSheet, TermTable, focusMark } from "./term-table";
import { useMarkSaver } from "./use-mark-saver";
import { YearTable } from "./year-table";

/** The address follows the term, so a reload or a link shows the same one. */
function rememberTerm(termKey: string): void {
  const url = new URL(globalThis.location.href);
  url.searchParams.set("term", termKey);
  globalThis.history.replaceState(null, "", url);
}

/**
 * A class's marks in one subject: a row for each student, a column for each thing that counts, and what the
 * term adds up to as it's typed. On a phone the names stay while the columns go by.
 */
export function GradeSheet({
  firstTerm,
  packed,
  skills,
  words,
}: {
  firstTerm: string | undefined;
  packed: PackedGrades;
  /** The official ones a term can be reported on, where reports go by skill. */
  skills: readonly SkillToGrade[];
  words: Words;
}) {
  const locale = useAppLocale();
  const table = useRef<HTMLDivElement>(null);
  const grades = useMemo(() => unpackGrades(packed), [packed]);
  const { classSubjectId, languages, terms } = grades;
  const saver = useMarkSaver({ classSubjectId, page: packed });
  const [termKey, setTermKey] = useState(firstTerm ?? grades.shownTerm);
  const [sheet, setSheet] = useState<OpenedSheet | null>(null);
  const students = applyMine({ grades, mine: saver.mine });
  const term = terms.find(({ key }) => key === termKey);

  const nameTerm = ({ name }: (typeof terms)[number]) =>
    readName({ language: locale, languages, name });

  const picker = (
    <NativeSelect
      aria-label={words.term}
      className="min-w-max"
      onChange={({ target: { value } }) => {
        setTermKey(value);
        rememberTerm(value);
      }}
      size="sm"
      value={term?.key ?? WHOLE_YEAR}
    >
      {terms.map((one) => (
        <NativeSelectOption key={one.key} value={one.key}>
          {nameTerm(one)}
        </NativeSelectOption>
      ))}
      {terms.length > 1 && <NativeSelectOption value={WHOLE_YEAR}>{words.year}</NativeSelectOption>}
    </NativeSelect>
  );

  const shared = { ...saver, grades, picker, students, words };

  if (!term) {
    return <YearTable {...shared} />;
  }

  const columns = grades.columns.filter((one) => one.termKey === term.key && !one.isRecovery);
  const missing = findFirstMissing({ columns, students });

  return (
    <>
      <TermTable {...shared} columns={columns} onOpen={setSheet} table={table} term={term} />
      <TermSheets
        columns={columns}
        grades={grades}
        onClose={() => setSheet(null)}
        save={saver.save}
        sheet={sheet}
        skills={skills}
        students={students}
        term={term}
        termName={nameTerm(term)}
      />
      <GradesBar
        columns={columns}
        grades={grades}
        onFindMissing={missing && (() => focusMark(table.current, missing))}
        students={students}
        term={term}
        words={words}
      />
    </>
  );
}
