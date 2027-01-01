"use client";

import { type getReport } from "@zoonk/core/schools/families/get-family";
import { pickScale } from "@zoonk/core/schools/marks/kind-scale";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { KindPicture, SubjectPicture } from "../look/picture";
import { ResultText, useMarkText } from "../marks/mark-text";
import { MyYear } from "../marks/my-year";
import { TermHeading, TermMarks } from "../marks/term-marks";
import { SkillLine } from "../tests/skill-heading";
import { ReadAloudButton } from "./read-aloud-button";

type Report = NonNullable<
  Extract<Awaited<ReturnType<typeof getReport>>, { data: unknown }>["data"]
>;

type Term = Report["terms"][number];
type Subject = Term["subjects"][number];
type Said = { language: string; words: string };

/** What the teacher wrote, put in the reader's language when it's still the same comment. */
function useSaid(report: Report | null, term: Term | undefined) {
  const told = report?.words.find(({ termKey }) => termKey === term?.key);

  const say = ({ comment, key }: Subject): Said | null => {
    const line = told?.lines.find(
      ({ original, subjectKey }) => subjectKey === key && original === comment,
    );

    if (told && line) {
      return { language: told.writtenIn, words: line.words };
    }

    return comment && report ? { language: report.paper.language, words: comment } : null;
  };

  return say;
}

function SubjectReport({
  name,
  paper: { habitScales, languages, scales },
  said,
  subject: { gradeKey, key, parts, value },
}: {
  name: string;
  paper: Report["paper"];
  said: Said | null;
  subject: Subject;
}) {
  const toText = useMarkText();
  const scale = scales[gradeKey] ?? null;
  // Each skill and habit has a level of its own, which no result says.
  const levels = parts.filter(({ cell, weight }) => weight === 0 && cell.value !== null);

  return (
    <li className="flex items-start gap-4">
      <SubjectPicture
        className="size-14 shrink-0"
        languages={languages}
        size={56}
        subjectKey={key}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-4">
          <h3 className="text-lg font-semibold tracking-tight wrap-anywhere">{name}</h3>
          {isMarked(scale) && value !== null && (
            <span className="shrink-0 text-2xl font-semibold tracking-tight">
              <ResultText scale={scale} value={value} />
            </span>
          )}
        </span>
        {said && (
          <p
            className="text-lg leading-snug wrap-anywhere whitespace-pre-line"
            dir={getTextDirection(said.language)}
            lang={said.language}
          >
            {said.words}
          </p>
        )}
        {levels.length > 0 && (
          <ListGroup>
            {levels.map(({ cell, id, kind, title }) => (
              <ListRow key={id}>
                <ListRowContent>
                  <ListRowTitle className="font-normal">{title}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="text-foreground font-sans">
                  {toText(pickScale({ gradeKey, habitScales, kind, scales }), cell.value)}
                </ListRowTrailing>
              </ListRow>
            ))}
          </ListGroup>
        )}
      </div>
    </li>
  );
}

/** How a test went, and a press away what they got of each skill it asked. */
function TestRow({ test: { outOf, points, skills, title } }: { test: Report["tests"][number] }) {
  const t = useExtracted();
  const format = useFormatNumber();

  const row = (
    <>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {t("{points} of {all}", { all: format(outOf), points: format(points) })}
      </ListRowTrailing>
    </>
  );

  if (!skills.some(({ skill }) => skill)) {
    return <ListRow>{row}</ListRow>;
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
        {row}
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <ul className="flex flex-col gap-2.5 ps-4 pt-1 pb-4">
          {skills.map(({ skill, ...got }) => (
            <li key={skill?.id ?? ""}>
              <SkillLine {...got} className="text-muted-foreground text-sm" skill={skill} />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** One thing to do together, and one to ask about. */
function AtHome({ atHome }: { atHome: NonNullable<Report["atHome"]> }) {
  const t = useExtracted();

  return (
    <section className="bg-success/15 flex items-start gap-4 rounded-xl p-5">
      <KindPicture className="size-14 shrink-0" kind="home" size={56} />
      <h2 className="sr-only">{t("At home")}</h2>
      <div
        className="flex min-w-0 flex-col gap-2 text-lg leading-snug wrap-anywhere"
        dir={getTextDirection(atHome.language)}
        lang={atHome.language}
      >
        <p>{atHome.do}</p>
        <p className="font-medium">{atHome.ask}</p>
      </div>
    </section>
  );
}

type Sheet = "days" | "earlier" | "notes" | "tests";

function SheetOf({
  content,
  name,
  onClose,
  title,
}: {
  content: React.ReactNode;
  name: string;
  onClose: () => void;
  title: string;
}) {
  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{name}</DrawerDescription>
        </SheetHeader>
        <DrawerContent className="gap-8">{content}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** How the year goes, then each subject of the term that's on. */
function LatestTerm({ report, words }: { report: Report; words: Words }) {
  const locale = useAppLocale();
  const { paper, scale, terms } = report;
  const [term] = terms;
  const say = useSaid(report, term);

  const nameOf = (name: Subject["name"]) =>
    readName({ language: locale, languages: paper.languages, name });

  return (
    <>
      <MyYear
        nameOf={nameOf}
        scale={scale}
        student={paper.students[0]}
        subjects={paper.subjects}
        words={words}
      />
      {term && (
        <PageSection>
          <TermHeading shared={report} term={term} words={words} />
          <ul className="flex flex-col gap-7 pt-2">
            {term.subjects.map((subject) => (
              <SubjectReport
                key={subject.id}
                name={nameOf(subject.name)}
                paper={paper}
                said={say(subject)}
                subject={subject}
              />
            ))}
          </ul>
        </PageSection>
      )}
    </>
  );
}

/** How a child is doing, for a tired parent to read or hear: each subject, what to do at home, and the rest by its picture. */
export function ChildReport({
  days,
  name,
  notes,
  personId,
  report,
  wordsHere,
}: {
  /** The days they were away or late this term. Null before anybody took attendance. */
  days: React.ReactNode;
  name: string;
  /** What teachers wrote for the family too. */
  notes: React.ReactNode;
  personId: string;
  /** Null before the school shared any grade. */
  report: Report | null;
  /** What marks and terms are called, in the reader's language. */
  wordsHere: Words | null;
}) {
  const t = useExtracted();
  const [opened, setOpened] = useState<Sheet | null>(null);
  const [term, ...earlier] = report?.terms ?? [];
  const tests = report?.tests ?? [];

  const sheets: Record<Sheet, { content: React.ReactNode; title: string }> = {
    days: { content: days, title: t("Days at school") },
    earlier: {
      content:
        report &&
        earlier.map((one) => <TermMarks key={one.key} shared={report} term={one} words={null} />),
      title: t({
        description: "A family opens the grades of the terms before this one.",
        message: "Earlier",
      }),
    },
    notes: { content: notes, title: t("Teachers’ notes") },
    tests: {
      content: (
        <ListGroup>
          {tests.map((test) => (
            <TestRow key={test.assignmentId} test={test} />
          ))}
        </ListGroup>
      ),
      title: t("Tests"),
    },
  };

  const open = (sheet: Sheet) => ({ onClick: () => setOpened(sheet) });

  return (
    <>
      {report && <LatestTerm report={report} words={wordsHere ?? report.paper.words} />}
      {report?.atHome && <AtHome atHome={report.atHome} />}
      <Doors>
        {tests.length > 0 && <Door kind="test" open={open("tests")} title={sheets.tests.title} />}
        {notes && <Door kind="notes" open={open("notes")} title={sheets.notes.title} />}
        {days && <Door kind="plan" open={open("days")} title={sheets.days.title} />}
        {report && term && (
          <Door
            kind="reportCard"
            open={{ href: `/children/${personId}/report/paper` }}
            title={report.paper.words.reportCard}
          />
        )}
        {earlier.length > 0 && (
          <Door kind="grades" open={open("earlier")} title={sheets.earlier.title} />
        )}
      </Doors>
      {opened && <SheetOf name={name} onClose={() => setOpened(null)} {...sheets[opened]} />}
    </>
  );
}

/** What each teacher wrote, to hear on the way home. */
export function HearReport({ report }: { report: Report }) {
  const [term] = report.terms;
  const say = useSaid(report, term);
  const heard = (term?.subjects ?? []).flatMap((subject) => say(subject) ?? []);

  return (
    heard[0] && (
      <ReadAloudButton language={heard[0].language} lines={heard.map(({ words }) => words)} />
    )
  );
}
