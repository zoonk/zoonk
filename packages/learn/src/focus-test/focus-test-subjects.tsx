"use client";

import {
  type FocusRow,
  type FocusTestFocus,
  type FocusTestSubject,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CrosshairIcon, PenLineIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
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
import { AreaDot } from "../exam/exam-areas";
import { useSubjectStateText } from "./use-focus-test-texts";

function subjectName(subject: Pick<FocusTestSubject, "name" | "shortName">): string {
  return subject.shortName ?? subject.name;
}

function AnswerCells({ subject }: { subject: FocusTestSubject }) {
  const chosen = subject.asked - subject.dontKnow;

  const cells = [
    ...Array.from({ length: subject.right }, () => "bg-success"),
    ...Array.from({ length: chosen - subject.right }, () => "bg-destructive"),
    ...Array.from(
      { length: subject.dontKnow },
      () => "bg-muted-foreground/30 dark:bg-muted-foreground/55",
    ),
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
    <ListRowTrailing className="gap-3">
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

export function FocusComparison({
  applied = false,
  focus,
  subjects,
}: {
  applied?: boolean;
  focus: FocusTestFocus;
  subjects: readonly FocusTestSubject[];
}) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <>
      {focus.suggestionChanged !== undefined && (
        <p className="text-muted-foreground text-sm">
          {focus.suggestionChanged
            ? t("Your answers changed the suggested focus.")
            : t("The suggested focus stayed the same.")}
        </p>
      )}
      <FocusSubjects rows={focus.rows} subjects={subjects} />
      {focus.currentSubjects?.length && !applied ? (
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-sm">{t("Your plan's focus")}</p>
          <p className="font-medium">
            {format.list(focus.currentSubjects, { type: "conjunction" })}
          </p>
        </div>
      ) : null}
    </>
  );
}

function FocusSubjects({
  rows,
  subjects,
}: {
  rows: readonly FocusRow[];
  subjects: readonly FocusTestSubject[];
}) {
  return (
    <ol className="flex flex-col gap-2" data-slot="focus-subjects">
      {rows.map((row) => {
        const subject = findSubject(subjects, row.subject.key);

        return (
          <li key={row.subject.key}>
            <ListRow
              className="data-highlighted:before:bg-warning/10 before:inset-y-0 before:rounded-2xl"
              data-highlighted=""
            >
              <ListRowLeading>
                <ListRowIcon className="text-warning">
                  <CrosshairIcon />
                </ListRowIcon>
              </ListRowLeading>
              <ListRowBody className="min-h-14">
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

function SubjectRow({ subject }: { subject: FocusTestSubject }) {
  const unchecked = subject.state === "notChecked";

  return (
    <ListRow role="listitem">
      <ListRowLeading>
        {unchecked ? (
          <ListRowIcon>
            <PenLineIcon />
          </ListRowIcon>
        ) : (
          <AreaDot colorKey={subject.colorKey} />
        )}
      </ListRowLeading>
      <ListRowBody>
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

export function OtherSubjects({
  focusKeys,
  subjects,
}: {
  focusKeys: readonly string[];
  subjects: readonly FocusTestSubject[];
}) {
  const t = useExtracted();
  const titleId = useId();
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
          <SubjectRow key={subject.key} subject={subject} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
