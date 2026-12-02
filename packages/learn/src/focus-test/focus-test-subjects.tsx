"use client";

import {
  type FocusRow,
  type FocusTestSubject,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CrosshairIcon, PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageSection, PageSectionTitle } from "../_components/page";
import { AreaDot, getAreaSubjects } from "../exam/exam-areas";
import { useSubjectStateText } from "./use-focus-test-texts";

function subjectName(subject: Pick<FocusTestSubject, "name" | "shortName">): string {
  return subject.shortName ?? subject.name;
}

/** One cell per answer: right, wrong, then the ones the learner didn't know yet. */
function AnswerCells({ subject }: { subject: FocusTestSubject }) {
  const chosen = subject.asked - subject.dontKnow;

  const cells = [
    ...Array.from({ length: subject.right }, () => "bg-success"),
    ...Array.from({ length: chosen - subject.right }, () => "bg-destructive"),
    ...Array.from({ length: subject.dontKnow }, () => "bg-muted-foreground/30"),
  ];

  return (
    <span aria-hidden="true" className="flex flex-wrap justify-end gap-1" data-slot="answer-cells">
      {cells.map((tone, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- Cells are positions, not items.
        <span className={cn("rounded-meter size-3", tone)} key={index} />
      ))}
    </span>
  );
}

/** How a subject's questions went: drawn as cells, counted beside them, read in words. */
function SubjectResult({ subject }: { subject: FocusTestSubject }) {
  const t = useExtracted();
  const state = useSubjectStateText()(subject);

  if (subject.state === "notChecked") {
    return <ListRowTrailing>{t("not in this test")}</ListRowTrailing>;
  }

  if (subject.state !== "answered") {
    return null;
  }

  const known = subject.asked > subject.dontKnow;

  return (
    <ListRowTrailing className="shrink-0 gap-3">
      <AnswerCells subject={subject} />
      <span aria-hidden="true" className="text-foreground min-w-[6ch] text-right">
        {known
          ? t("{right} of {total}", {
              right: String(subject.right),
              total: String(subject.asked - subject.dontKnow),
            })
          : "–"}
      </span>
      <span className="sr-only">{state}</span>
    </ListRowTrailing>
  );
}

function findSubject(subjects: readonly FocusTestSubject[], key: string) {
  return subjects.find((subject) => subject.key === key);
}

/** The subjects the test says to focus on: the screen's one thing, tinted to say "look here". */
export function FocusSubjects({
  rows,
  subjects,
}: {
  rows: readonly FocusRow[];
  subjects: readonly FocusTestSubject[];
}) {
  return (
    <ol className="-mx-2.5 flex flex-col gap-2" data-slot="focus-subjects">
      {rows.map((row) => {
        const subject = findSubject(subjects, row.subject.key);

        return (
          <li className="bg-warning/10 rounded-2xl px-2.5" key={row.subject.key}>
            <ListRow>
              <ListRowLeading>
                <ListRowIcon className="text-warning size-5 [&_svg]:size-5">
                  <CrosshairIcon />
                </ListRowIcon>
              </ListRowLeading>
              <ListRowBody className="min-h-14 flex-nowrap">
                <ListRowContent>
                  <ListRowTitle>{subjectName(row.subject)}</ListRowTitle>
                </ListRowContent>
                {subject && <SubjectResult subject={subject} />}
              </ListRowBody>
            </ListRow>
          </li>
        );
      })}
    </ol>
  );
}

function SubjectRow({
  dots,
  subject,
}: {
  dots: ReturnType<typeof getAreaSubjects>;
  subject: FocusTestSubject;
}) {
  const unchecked = subject.state === "notChecked";

  return (
    <ListRow role="listitem">
      <ListRowLeading>
        {unchecked ? (
          <ListRowIcon>
            <PenLineIcon />
          </ListRowIcon>
        ) : (
          <AreaDot subject={dots.get(subjectName(subject)) ?? "general"} />
        )}
      </ListRowLeading>
      <ListRowBody className="flex-nowrap">
        <ListRowContent>
          <ListRowTitle className={cn("font-normal", unchecked && "text-muted-foreground")}>
            {subjectName(subject)}
          </ListRowTitle>
        </ListRowContent>
        <SubjectResult subject={subject} />
      </ListRowBody>
    </ListRow>
  );
}

/** Every subject the focus rows don't show, in the notice's order. */
export function OtherSubjects({
  focusKeys,
  subjects,
}: {
  focusKeys: readonly string[];
  subjects: readonly FocusTestSubject[];
}) {
  const t = useExtracted();
  const titleId = useId();
  const dots = getAreaSubjects(subjects.map((subject) => subjectName(subject)));
  const others = subjects.filter((subject) => !focusKeys.includes(subject.key));

  if (others.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={titleId} className="w-full gap-0">
      <PageSectionTitle id={titleId}>
        {focusKeys.length > 0 ? t("Other subjects") : t("Subjects")}
      </PageSectionTitle>
      <ListGroup role="list">
        {others.map((subject) => (
          <SubjectRow dots={dots} key={subject.key} subject={subject} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
