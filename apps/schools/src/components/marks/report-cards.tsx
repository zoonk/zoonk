"use client";

import { getGradesPath, getPapersPath, getReportsPath } from "@/lib/school-paths";
import { type PackedGrades, unpackGrades } from "@zoonk/core/schools/marks/pack-grades";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { MissingGrade } from "./missing-grade";
import { OpenTestsSheet } from "./open-tests-sheet";
import { ReportActions } from "./report-actions";
import { ResultDecision } from "./result-decision";
import { reviewTerm } from "./review-term";

type Term = SeenGrades["terms"][number];

function TermAction({
  grades,
  term,
  words,
  subject,
  openGaps,
  comments,
  gradesHref,
}: {
  grades: SeenGrades;
  term: Term;
  words: Words;
  subject: string;
  openGaps: (() => void) | null;
  comments: string | null;
  gradesHref: string | null;
}) {
  const t = useExtracted();
  const [tests, setTests] = useState(false);
  const scope = { classSubjectId: grades.classSubjectId, termKey: term.key };

  if (!grades.may.changeMarks) {
    return null;
  }

  const enterGrades =
    gradesHref && !term.closedOn ? (
      <EnterLink href={gradesHref}>{words.enterMarks}</EnterLink>
    ) : null;

  if (!term.closedOn) {
    if (term.openTests.length > 0) {
      return (
        <BottomBar>
          <EnterButton onClick={() => setTests(true)}>{t("See open tests")}</EnterButton>
          {tests && <OpenTestsSheet tests={term.openTests} onClose={() => setTests(false)} />}
        </BottomBar>
      );
    }

    if (openGaps) {
      return (
        <BottomBar>
          <EnterButton onClick={openGaps}>{t("See what’s missing")}</EnterButton>
        </BottomBar>
      );
    }

    if (comments) {
      return (
        <BottomBar>
          <EnterLink href={comments}>{t("Write comments")}</EnterLink>
        </BottomBar>
      );
    }

    if (!term.isEnding) {
      return enterGrades && <BottomBar>{enterGrades}</BottomBar>;
    }
  }

  return (
    <ResultDecision
      enterGrades={enterGrades}
      sharesWithFamilies={grades.sharesWithFamilies}
      key={term.closedOn}
      scope={scope}
      closeLabel={words.closeTerm}
      closed={Boolean(term.closedOn)}
      shown={term.shown}
      nextSharing={grades.nextSharing}
      timeZone={grades.timeZone}
      subject={subject}
    />
  );
}

const gapId = ({ column, student }: ReturnType<typeof reviewTerm>["gaps"][number]) =>
  `${column.id}:${student.enrollmentId}`;

function openStudent({
  student,
  grades,
  gaps,
  term,
  comment,
  setPicked,
  showsComments,
  gradesHref,
}: {
  student: SeenGrades["students"][number];
  grades: SeenGrades;
  gaps: ReturnType<typeof reviewTerm>["gaps"];
  term: Term;
  comment: (id: string) => string;
  setPicked: (id: string) => void;
  showsComments: boolean;
  gradesHref: string;
}) {
  const { classId, may, papers } = grades;
  const own = may.changeMarks && gaps.find((one) => one.student === student);

  if (own) {
    return { onClick: () => setPicked(gapId(own)) };
  }

  if (showsComments) {
    return { href: comment(student.enrollmentId) };
  }

  if (papers === "print" && student.terms[term.key]?.isClosed) {
    return {
      href: `${getPapersPath(classId, student.personId)}&term=${encodeURIComponent(term.key)}`,
    };
  }

  return { href: `${gradesHref}&for=${student.personId}` };
}

export function ReportCards({
  packed,
  termKey,
  words,
  children,
}: {
  packed: PackedGrades;
  termKey?: string;
  words: Words;
  /** The subjects to pick from, where there are several. */
  children: React.ReactNode;
}) {
  const grades = useMemo(() => unpackGrades(packed), [packed]);
  const { classId, className, classSubjectId, languages, terms, may } = grades;
  const t = useExtracted();
  const language = useAppLocale();
  const [picked, setPicked] = useState<string | null>(null);

  const term =
    terms.find(({ key }) => key === termKey) ??
    terms.find(({ key }) => key === grades.shownTerm) ??
    terms.at(-1);

  if (!term) {
    return null;
  }

  const path = { classId, subjectId: classSubjectId, termKey: term.key };
  const gradesHref = getGradesPath(path);
  const reportHref = getReportsPath(path);
  const comment = (id: string) => `${reportHref}&show=comments&for=${id}` as const;

  const review = reviewTerm({ grades, term });
  const { students, gaps, showsComments, required, optional } = review;

  const first = gaps[0];

  const index = Math.max(
    0,
    gaps.findIndex((one) => gapId(one) === picked),
  );

  const gap = picked && gaps[index];
  const next = gaps[(index + 1) % gaps.length];

  const name = (one: Term) => readName({ language, languages, name: one.name });
  const subject = readName({ language, languages, name: grades.subjectName });
  // A class that exists for one subject often has its name.
  const about = [...new Set([className, subject])];

  return (
    <PlaceChildPage
      back={
        // Whoever grades comes from the grades, and the office from what it prints.
        may.changeMarks
          ? { href: gradesHref, label: words.marks }
          : { href: getPapersPath(classId), label: t("Papers") }
      }
      title={t("Report cards")}
      subtitle={children ? className : <FactSegments facts={about} />}
      actions={
        <ReportActions
          grades={grades}
          term={term}
          words={words}
          readyToPrint={review.readyToPrint}
          comments={showsComments ? comment("all") : null}
        />
      }
      readout={
        students.length > 0 && (
          <span className="text-muted-foreground text-sm tabular-nums">
            {t("{ready, number} of {total, number} ready", {
              ready: review.ready,
              total: students.length,
            })}
          </span>
        )
      }
      bar={
        students.length > 0 && (
          <TermAction
            grades={grades}
            term={term}
            subject={[...about, name(term)].join(" · ")}
            words={words}
            gradesHref={review.isStarted ? null : gradesHref}
            openGaps={first ? () => setPicked(gapId(first)) : null}
            comments={required ? comment(required.enrollmentId) : null}
          />
        )
      }
    >
      {children}
      {students.length === 0 && <p>{t("No students yet")}</p>}
      <FaceWall>
        {review.people.map((student) => (
          <FaceWallPerson
            key={student.enrollmentId}
            label={student.name.short}
            person={{ id: student.personId, name: student.name.full }}
            open={openStudent({
              comment,
              gaps,
              grades,
              gradesHref,
              setPicked,
              showsComments,
              student,
              term,
            })}
            state={review.isMissing(student) ? undefined : "done"}
            dot={review.isMissing(student) ? t("Missing grade or comment") : undefined}
          />
        ))}
      </FaceWall>
      {optional && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={comment(optional.enrollmentId)}
        >
          {t("Write comments")}
        </LearnLink>
      )}
      {gap && may.changeMarks && (
        <MissingGrade
          key={gapId(gap)}
          grades={grades}
          gap={gap}
          current={index + 1}
          of={gaps.length}
          onNext={() => setPicked(next ? gapId(next) : null)}
          onClose={() => setPicked(null)}
        />
      )}
    </PlaceChildPage>
  );
}
