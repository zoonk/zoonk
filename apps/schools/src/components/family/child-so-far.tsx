"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { FirstRows } from "../look/first-ones";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { type Report } from "./child-report";
import { TestRow } from "./report-test-row";

/** Enough to say how the last weeks went. */
const MOST_TESTS = 3;

/** How a child is doing before the school shared any grade: everything there is to know, with nothing to open first. */
export function ChildSoFar({
  days,
  notes,
  tests,
}: {
  /** The days they were away or late this term. Null before anybody took attendance. */
  days: React.ReactNode;
  /** What teachers wrote for the family too. */
  notes: React.ReactNode;
  tests: Report["tests"];
}) {
  const t = useExtracted();

  if (!days && !notes && tests.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          ground="unwritten"
          picture={getKindPicture("grades")}
          title={t({
            description:
              "On a family's page about a child whose school hasn't said how they do yet.",
            message: "No tests or grades yet",
          })}
        />
      </CoverShelf>
    );
  }

  return (
    <>
      {days && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "Opens the days a student was away or late.", message: "Days away" })}
          </PageSectionTitle>
          {days}
        </PageSection>
      )}
      {tests.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Tests")}</PageSectionTitle>
          <ListGroup>
            <FirstRows
              most={MOST_TESTS}
              rows={tests.map((test) => (
                <TestRow key={test.assignmentId} test={test} />
              ))}
            />
          </ListGroup>
        </PageSection>
      )}
      {notes && (
        <PageSection>
          <PageSectionTitle>{t("Teachers’ notes")}</PageSectionTitle>
          {notes}
        </PageSection>
      )}
    </>
  );
}
