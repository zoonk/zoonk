"use client";

import { getOwnTestPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { pickScale } from "@zoonk/core/schools/marks/kind-scale";
import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HowMade } from "./how-made";
import { ResultText } from "./mark-text";
import { MyYear, YearForTeacher } from "./my-year";

type Term = SharedMarks["terms"][number];
type Subject = Term["subjects"][number];
type Part = Subject["parts"][number];
type Test = SharedMarks["tests"][number];

/** Each skill has its level, and nothing is made of them. */
function hasOwnLevels({ parts, value }: Subject): boolean {
  return value === null && parts.some(({ weight }) => weight === 0);
}

/** The newest test, which is what a student came to see. */
function NewestTest({ test: { assignmentId, outOf, points, title } }: { test: Test }) {
  const t = useExtracted();
  const format = useFormatNumber();

  return (
    <div className="flex items-end justify-between gap-4 rounded-2xl border p-5">
      <div className="min-w-0">
        <BigQuantity>
          {t("{points} of {all}", { all: format(outOf), points: format(points) })}
        </BigQuantity>
        <p className="mt-1 truncate text-base font-medium">{title}</p>
      </div>
      <LearnLink
        className={buttonVariants({ size: "lg", variant: "outline" })}
        href={getOwnTestPath(assignmentId)}
      >
        {t({
          description: "Opens a test a student took, with why each answer is right.",
          message: "See why",
        })}
      </LearnLink>
    </div>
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

/** A student's own marks, once their teacher shared them: the newest test, then each term by subject. */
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
  const [opened, setOpened] = useState<{ subject: Subject; term: Term } | null>(null);

  if (!marks) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description: "A student's page of marks before their teacher shared any.",
          message: "They show up here when your teacher shares them.",
        })}
      </p>
    );
  }

  const {
    isYearForTeacher,
    paper: { languages, students, ...paper },
    scale,
    terms,
    tests: [newest, ...tests],
  } = marks;

  /** The grade a term was earned in says what its marks are out of, whatever grade they're in now. */
  const scaleOf = ({ gradeKey }: Subject, kind: Part["kind"] = "byHand") =>
    pickScale({ gradeKey, habitScales: paper.habitScales, kind, scales: paper.scales });

  const say = (name: Subject["name"]) => readName({ language: locale, languages, name });

  return (
    <>
      {isYearForTeacher ? (
        <YearForTeacher words={words ?? paper.words} />
      ) : (
        <MyYear
          nameOf={say}
          scale={scale}
          student={students[0]}
          subjects={paper.subjects}
          words={words ?? paper.words}
        />
      )}
      {newest && <NewestTest test={newest} />}
      {terms.map((term) => (
        <PageSection key={term.key}>
          <PageSectionTitle>{say(term.name)}</PageSectionTitle>
          <ListGroup>
            {term.subjects.map((subject) => (
              <ListRowButton
                aria-haspopup="dialog"
                key={subject.id}
                onClick={() => setOpened({ subject, term })}
              >
                <ListRowLeading>
                  <SubjectGlyph subject={getSchoolSubject(subject.key)} />
                </ListRowLeading>
                <ListRowContent>
                  <ListRowTitle>{say(subject.name)}</ListRowTitle>
                </ListRowContent>
                {isMarked(scaleOf(subject)) && !hasOwnLevels(subject) && (
                  <ListRowTrailing className="text-foreground text-base">
                    <ResultText scale={scaleOf(subject)} value={subject.value} />
                  </ListRowTrailing>
                )}
              </ListRowButton>
            ))}
          </ListGroup>
        </PageSection>
      ))}
      {tests.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Tests")}</PageSectionTitle>
          <ListGroup>
            {tests.map(({ assignmentId, outOf, points, subjectKey, title }) => (
              <ListRowLink href={getOwnTestPath(assignmentId)} key={assignmentId}>
                <ListRowLeading>
                  <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
                </ListRowLeading>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing>
                  {t("{points} of {all}", { all: format(outOf), points: format(points) })}
                </ListRowTrailing>
              </ListRowLink>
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
