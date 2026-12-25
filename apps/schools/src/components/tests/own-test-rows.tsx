"use client";

import { getTestPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type OwnTest } from "@zoonk/core/schools/tests/own-tests";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { ClipboardCheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { useCopyTest } from "./give-again";

const FEW = 5;
const SHOWN = 4;

/** What it's called, which classes had it and when the last one did. */
function OwnTestBody({ test: { classes, day, title, today } }: { test: OwnTest }) {
  const locale = useAppLocale();
  const format = useFormatter();

  const names = classes
    .map(({ name }) => name)
    .toSorted((a, b) => a.localeCompare(b, locale, { numeric: true }));

  return (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">
        <span>{format.list(names)}</span>
        <span>{formatIsoDate({ isoDate: day, locale, today })}</span>
      </ListRowTrailing>
    </ListRowBody>
  );
}

/** Every test somebody gave, each opening the last class's. */
export function OwnTestLinks({ tests }: { tests: readonly OwnTest[] }) {
  return (
    <ListGroup as="ul">
      {tests.map((test) => (
        <li key={test.assignmentIds[0]}>
          <ListRowLink href={getTestPath(test.assignmentIds[0] ?? "")}>
            <ListRowLeading>
              <SubjectGlyph subject={getSchoolSubject(test.subjectKey)} />
            </ListRowLeading>
            <OwnTestBody test={test} />
          </ListRowLink>
        </li>
      ))}
    </ListGroup>
  );
}

/** Those another class could have, each a press away from being its own draft. */
export function OwnTestsToGive({
  classSubjectId,
  tests,
}: {
  classSubjectId: string;
  tests: readonly OwnTest[];
}) {
  const t = useExtracted();
  const { copy, pending } = useCopyTest();
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll || tests.length <= FEW ? tests : tests.slice(0, SHOWN);

  return (
    <>
      {shown.map((test) => (
        <ListRowButton
          aria-busy={pending || undefined}
          disabled={pending}
          key={test.assignmentIds[0]}
          onClick={() => copy({ assignmentId: test.assignmentIds[0] ?? "", classSubjectId })}
        >
          <ListRowIcon>
            <ClipboardCheckIcon />
          </ListRowIcon>
          <OwnTestBody test={test} />
        </ListRowButton>
      ))}
      {shown.length < tests.length && (
        <Button
          className="mt-3 self-start"
          onClick={() => setShowsAll(true)}
          size="sm"
          variant="outline"
        >
          {t("Show all {count, number}", { count: tests.length })}
        </Button>
      )}
    </>
  );
}
