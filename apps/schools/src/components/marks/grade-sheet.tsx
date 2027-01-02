"use client";

import { WHOLE_YEAR } from "@zoonk/core/schools/diary/whole-year";
import { type SkillToGrade } from "@zoonk/core/schools/marks/get-marks";
import { type PackedGrades, unpackGrades } from "@zoonk/core/schools/marks/pack-grades";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { GradesBar } from "./grades-bar";
import { applyMine, hasGrades, hasOnlyComments } from "./sheet-view";
import { TermSheets } from "./term-sheets";
import { type OpenedSheet, TermTable } from "./term-table";
import { useMarkSaver } from "./use-mark-saver";
import { useFocusAdded } from "./use-picked-column";
import { YearTable } from "./year-table";

/** An earlier term with marks that nobody closed, and the way to it. */
function WaitingTerm({ name, onOpen }: { name: string; onOpen: () => void }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowButton onClick={onOpen}>
        <ListRowIcon>
          <CircleAlertIcon aria-hidden="true" className="text-warning" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description: "A school term whose grades a teacher didn't close. {term} is its name.",
              message: "{term} isn’t closed yet",
              values: { term: name },
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowButton>
    </ListGroup>
  );
}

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
  firstPerson,
  firstTerm,
  packed,
  skills,
  words,
}: {
  firstPerson?: string;
  firstTerm: string | undefined;
  packed: PackedGrades;
  /** The official ones a term can be reported on, where reports go by skill. */
  skills: readonly SkillToGrade[];
  words: Words;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const table = useRef<HTMLDivElement>(null);
  const grades = useMemo(() => unpackGrades(packed), [packed]);
  const { classSubjectId, languages, terms } = grades;
  const saver = useMarkSaver({ classSubjectId, page: packed });
  const [termKey, setTermKey] = useState(firstTerm ?? grades.shownTerm);
  const initial = grades.students.find((student) => student.personId === firstPerson);

  const [sheet, setSheet] = useState<OpenedSheet | null>(
    initial ? { enrollmentId: initial.enrollmentId, is: "result" } : null,
  );

  const students = applyMine({ grades, mine: saver.mine });
  const term = terms.find(({ key }) => key === termKey);
  const columns = grades.columns.filter((one) => one.termKey === term?.key && !one.isRecovery);
  const focusWhenAdded = useFocusAdded({ columns, table });

  const nameTerm = ({ name }: (typeof terms)[number]) =>
    readName({ language: locale, languages, name });

  function openTerm(key: string) {
    setSheet(null);
    setTermKey(key);
    rememberTerm(key);
  }

  const picker = (
    <NativeSelect
      aria-label={words.term}
      className="min-w-max"
      onChange={({ target: { value } }) => openTerm(value)}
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

  const waiting = terms.find(({ key }) => key === grades.waitingTerm && key !== term.key);

  // Before the first grade a list of names says nothing, and what there is to do would be under all of them.
  const isEmpty = !hasOnlyComments(grades) && !hasGrades({ columns, students, term });

  return (
    <>
      {waiting && <WaitingTerm name={nameTerm(waiting)} onOpen={() => openTerm(waiting.key)} />}
      {isEmpty ? (
        <>
          <div className="w-fit">{picker}</div>
          <CoverShelf>
            <SchoolCover
              actions={
                grades.may.changeMarks &&
                !term.hasClosed && (
                  <EnterButton
                    aria-haspopup="dialog"
                    onClick={() => setSheet({ is: "add" })}
                    size="lg"
                  >
                    {words.enterMarks}
                  </EnterButton>
                )
              }
              ground="unwritten"
              picture={getKindPicture("grades")}
              title={t("No grades yet")}
            />
          </CoverShelf>
        </>
      ) : (
        <TermTable
          key={term.key}
          {...shared}
          columns={columns}
          onOpen={setSheet}
          table={table}
          term={term}
        />
      )}
      <TermSheets
        columns={columns}
        grades={grades}
        onAdded={() => {
          focusWhenAdded();
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
        save={saver.save}
        sheet={sheet}
        skills={skills}
        students={students}
        term={term}
        termName={nameTerm(term)}
      />
      {!isEmpty && <GradesBar columns={columns} grades={grades} students={students} term={term} />}
    </>
  );
}
