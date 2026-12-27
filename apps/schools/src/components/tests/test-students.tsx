"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Face } from "../class/face";
import { StudentTest } from "./student-test";

type Student = TestPage["students"][number];

function StudentMark({
  isFirst,
  isPaper,
  keepsResults,
  student,
}: {
  isFirst: boolean;
  isPaper: boolean;
  keepsResults: boolean;
  student: Student;
}) {
  const t = useExtracted();
  const { score, state, wasAway } = student;

  if (wasAway) {
    return t({
      description: "A student who wasn't at school the day work was given.",
      message: "Was away",
    });
  }

  if (state === "started") {
    if (isPaper) {
      return t({
        description: "Not every page of a student's paper test was read yet.",
        message: "A page is missing",
      });
    }

    return t({
      description: "A student who began the work and hasn't ended it.",
      message: "Started",
    });
  }

  const finished = (
    <>
      <DoneMark />
      <span className="sr-only">
        {t({ description: "A student finished what they were given.", message: "Finished" })}
      </span>
    </>
  );

  if (!score) {
    return keepsResults && state === "done" ? finished : null;
  }

  return (
    <>
      {score.waiting > 0 && (
        <>
          <MailIcon aria-hidden="true" className="text-foreground size-4" />
          <span className="sr-only">{t("To check")}</span>
        </>
      )}
      {isFirst ? (
        finished
      ) : (
        <span className="text-foreground font-mono text-sm tabular-nums">
          {t({
            description: "A student's points in a test, of how many there were.",
            message: "{got, number}/{of, number}",
            values: { got: score.got, of: score.of },
          })}
        </span>
      )}
    </>
  );
}

/** Everyone in the class's own order, never by score. A press opens what one of them answered. */
export function TestStudents({
  assignmentId,
  isFirst,
  keepsResults,
  mayChange,
  mayCountLate,
  students,
  way,
}: Pick<
  TestPage,
  "isFirst" | "keepsResults" | "mayChange" | "mayCountLate" | "students" | "way"
> & { assignmentId: string }) {
  const t = useExtracted();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = students.find(({ enrollmentId }) => enrollmentId === openId);

  return (
    <PageSection>
      <PageSectionTitle>{t("Students")}</PageSectionTitle>
      <ListGroup>
        {students.map((student) => {
          const { enrollmentId, name, score } = student;

          const content = (
            <>
              <Face className="self-center" initials={name.initials} />
              <ListRowContent className="min-h-13">
                <ListRowTitle>{name.full}</ListRowTitle>
                {student.cameAfter && (
                  <ListRowDescription>{t("Came in after grades closed")}</ListRowDescription>
                )}
              </ListRowContent>
              <ListRowTrailing className="font-sans">
                <StudentMark
                  isFirst={isFirst}
                  isPaper={way === "paper"}
                  keepsResults={keepsResults}
                  student={student}
                />
              </ListRowTrailing>
            </>
          );

          return score ? (
            <button
              className={cn(LIST_ROW_INTERACTIVE_CLASS)}
              key={enrollmentId}
              onClick={() => setOpenId(enrollmentId)}
              type="button"
            >
              {content}
            </button>
          ) : (
            <ListRow key={enrollmentId}>{content}</ListRow>
          );
        })}
      </ListGroup>
      {open && (
        <StudentTest
          assignmentId={assignmentId}
          isFirst={isFirst}
          mayChange={mayChange}
          mayCountLate={mayCountLate}
          onClose={() => setOpenId(null)}
          student={open}
          students={students}
        />
      )}
    </PageSection>
  );
}
