"use client";

import { getOwnTestPath } from "@/lib/school-paths";
import { pickScale } from "@zoonk/core/schools/marks/kind-scale";
import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { SubjectPicture } from "../look/picture";
import { SchoolCover } from "../look/school-cover";
import { HowMade } from "./how-made";
import { ResultText } from "./mark-text";
import { MyYear, YearForTeacher } from "./my-year";

type Term = SharedMarks["terms"][number];
type Subject = Term["subjects"][number];
type Part = Subject["parts"][number];

/** Each skill has its level, and nothing is made of them. */
function hasOwnLevels({ parts, value }: Subject): boolean {
  return value === null && parts.some(({ weight }) => weight === 0);
}

/** A subject and its grade: what it's made of is one press away. */
function GradeCard({
  name,
  onOpen,
  shown,
  subject: { key },
  ...picture
}: {
  languages: readonly string[];
  name: string;
  onOpen: () => void;
  /** Null for one that has a level for each skill, and no grade of its own. */
  shown: React.ReactNode;
  subject: Subject;
}) {
  return (
    <li className="contents">
      <button
        aria-haspopup="dialog"
        className="bg-muted/70 hover:bg-muted press focus-visible:ring-ring/50 flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl px-3 py-6 text-center outline-none focus-visible:ring-[3px]"
        onClick={onOpen}
        type="button"
      >
        <SubjectPicture className="size-12" size={48} subjectKey={key} {...picture} />
        {shown && (
          <span className="text-3xl font-semibold tracking-tight wrap-anywhere">{shown}</span>
        )}
        <span className="text-sm font-medium wrap-anywhere">{name}</span>
      </button>
    </li>
  );
}

function SubjectSheet({
  name,
  onClose,
  scaleOf,
  subject,
  termName,
}: {
  name: string;
  onClose: () => void;
  scaleOf: (subject: Subject, kind?: Part["kind"]) => Scale | null;
  subject: Subject;
  termName: string;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{name}</DrawerTitle>
          <DrawerDescription>{termName}</DrawerDescription>
        </SheetHeader>
        <DrawerContent className="gap-6">
          {subject.comment && (
            <p className="text-base leading-7 wrap-anywhere whitespace-pre-line">
              {subject.comment}
            </p>
          )}
          {(isMarked(scaleOf(subject)) || subject.parts.length > 0) && (
            <HowMade
              parts={subject.parts.map((part) => ({
                ...part,
                key: part.id,
                scale: scaleOf(subject, part.kind),
              }))}
              scale={scaleOf(subject)}
              value={subject.value}
            />
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

const YEAR = "year";

/**
 * A student's own grades, once their teacher shared them: one term at a time, the newest first, each subject's what it's
 * made of a press away, and then their tests.
 */
export function MyMarks({
  marks,
  words,
}: {
  marks: SharedMarks | null;
  /** In the reader's language. */
  words: Words | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatNumber();
  const pickId = useId();
  const [opened, setOpened] = useState<{ subject: Subject; term: Term } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  if (!marks) {
    return (
      <CoverShelf>
        <SchoolCover
          ground="unwritten"
          line={t({
            description: "A student's page of marks before their teacher shared any.",
            message: "They show up here when your teacher shares them.",
          })}
          picture={getKindPicture("grades")}
          title={t("Nothing here yet")}
        />
      </CoverShelf>
    );
  }

  const {
    isYearForTeacher,
    paper: { languages, students, ...paper },
    scale,
    terms,
    tests,
  } = marks;

  const shownWords = words ?? paper.words;

  /** The grade a term was earned in says what its marks are out of, whatever grade they're in now. */
  const scaleOf = ({ gradeKey }: Subject, kind: Part["kind"] = "byHand") =>
    pickScale({ gradeKey, habitScales: paper.habitScales, kind, scales: paper.scales });

  const say = (name: Subject["name"]) => readName({ language: locale, languages, name });

  const [student] = students;

  const hasYear =
    isYearForTeacher ||
    Boolean(student && (student.outcome || student.subjects.some(({ year }) => year !== null)));

  const views = [
    ...(hasYear ? [{ key: YEAR, name: shownWords.year }] : []),
    ...terms.map(({ key, name }) => ({ key, name: say(name) })),
  ];

  const current = views.find(({ key }) => key === picked) ?? views[0];
  const term = terms.find(({ key }) => key === current?.key);

  return (
    <>
      {views.length > 1 && current && (
        <div className="self-start">
          <label className="sr-only" htmlFor={pickId}>
            {t({
              description: "Names the field where a student picks which term's grades to see.",
              message: "Term",
            })}
          </label>
          <NativeSelect
            id={pickId}
            onChange={(event) => setPicked(event.target.value)}
            value={current.key}
          >
            {views.map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      {current?.key === YEAR && isYearForTeacher && <YearForTeacher words={shownWords} />}
      {current?.key === YEAR && !isYearForTeacher && (
        <MyYear
          languages={languages}
          nameOf={say}
          scale={scale}
          student={student}
          subjects={paper.subjects}
          words={shownWords}
        />
      )}
      {term && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {term.subjects.map((subject) => (
            <GradeCard
              key={subject.id}
              languages={languages}
              name={say(subject.name)}
              onOpen={() => setOpened({ subject, term })}
              shown={
                isMarked(scaleOf(subject)) &&
                !hasOwnLevels(subject) && (
                  <ResultText isInColumn={false} scale={scaleOf(subject)} value={subject.value} />
                )
              }
              subject={subject}
            />
          ))}
        </ul>
      )}
      {tests.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Tests")}</PageSectionTitle>
          <ListGroup>
            {tests.map(({ assignmentId, outOf, points, title }) => (
              <PictureRow
                key={assignmentId}
                open={{ href: getOwnTestPath(assignmentId) }}
                picture={getKindPicture("test")}
                title={title}
              >
                <span className="text-foreground text-base font-semibold tabular-nums">
                  {t("{points} of {all}", { all: format(outOf), points: format(points) })}
                </span>
              </PictureRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {opened && (
        <SubjectSheet
          name={say(opened.subject.name)}
          onClose={() => setOpened(null)}
          scaleOf={scaleOf}
          subject={opened.subject}
          termName={say(opened.term.name)}
        />
      )}
    </>
  );
}
