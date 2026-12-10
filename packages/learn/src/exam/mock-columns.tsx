"use client";

import {
  type ExamMockSummary,
  type ExamRunningMock,
  type ExamView,
} from "@zoonk/core/exams/view/exam-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { useFormatIsoDate, useFormatMomentDate } from "../_utils/iso-date";
import { LearnLink } from "../learn-link";
import { getMockSubject, useMockTitle } from "../mock/mock-labels";
import { useExamScreen } from "./exam-context";

const TITLE_ID = "exam-mocks-title";

/** Past this many columns their labels would touch, so only the newest keeps its words. */
const LABELED_COLUMNS = 4;

const PERCENT = 100;

/** An empty column still shows a sliver of fill, so a zero reads as taken. */
const LEAST_FILL = 4;

/** The share a column fills: right answers, or the net score where wrong answers cost. */
function getMockShare(mock: Pick<ExamMockSummary, "correct" | "measure" | "scoring" | "total">) {
  if (mock.total <= 0) {
    return 0;
  }

  const value = mock.scoring === "net" ? mock.measure : mock.correct;
  return Math.min(1, Math.max(0, value / mock.total));
}

function ColumnLabel({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "text-muted-foreground flex h-5 items-center justify-center font-mono text-xs whitespace-nowrap tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

const COLUMN_CLASS = "flex min-w-0 shrink basis-12";

const AXIS_LABEL_CLASS =
  "block h-auto min-h-5 max-w-full text-center text-balance whitespace-normal";

const COLUMN_BODY_CLASS = "group/column flex w-full flex-col items-center gap-1.5 outline-none";

const BAR_CLASS =
  "relative flex h-24 w-full min-w-3 items-end overflow-hidden rounded-lg transition-[outline] group-focus-visible/column:outline-ring/60 group-focus-visible/column:outline-3 group-hover/column:brightness-95";

function TakenColumn({ labeled, mock }: { labeled: boolean; mock: ExamMockSummary }) {
  const t = useExtracted();
  const { hrefs } = useExamScreen();
  const formatDay = useFormatMomentDate();
  const share = getMockShare(mock);
  const percent = `${Math.round(share * PERCENT)}%`;
  const date = formatDay(mock.finishedAt);
  const subject = getMockSubject(mock);
  const name = t("Mock exam {number}", { number: String(mock.number) });
  const label = [name, subject, percent, date].filter(Boolean).join(", ");

  const content = (
    <>
      <ColumnLabel className="text-foreground font-medium">{labeled && percent}</ColumnLabel>
      <span className={cn(BAR_CLASS, "bg-muted")}>
        <span
          className="bg-success w-full rounded-lg"
          style={{ height: `${Math.max(share * PERCENT, LEAST_FILL)}%` }}
        />
      </span>
      <ColumnLabel className={AXIS_LABEL_CLASS}>{labeled && date}</ColumnLabel>
    </>
  );

  return (
    <li className={COLUMN_CLASS} data-slot="mock-column">
      {mock.blockId ? (
        <LearnLink aria-label={label} className={COLUMN_BODY_CLASS} href={hrefs.mock(mock.blockId)}>
          {content}
        </LearnLink>
      ) : (
        <span aria-label={label} className={COLUMN_BODY_CLASS} role="img">
          {content}
        </span>
      )}
    </li>
  );
}

function RunningColumn({ running }: { running: ExamRunningMock }) {
  const t = useExtracted();
  const title = useMockTitle();
  const { hrefs } = useExamScreen();

  const label = t("Continue {mock}: {answered, number} of {questions, number} answered", {
    answered: running.answered,
    mock: title(running),
    questions: running.questions,
  });

  return (
    <li aria-current="step" className={COLUMN_CLASS} data-slot="mock-column">
      <LearnLink aria-label={label} className={COLUMN_BODY_CLASS} href={hrefs.mock(running.id)}>
        <ColumnLabel />
        <span className={cn(BAR_CLASS, "border-foreground border-2")}>
          <PlayIcon
            aria-hidden="true"
            className="fill-foreground absolute inset-x-0 bottom-2.5 mx-auto size-4"
          />
        </span>
        <ColumnLabel className="text-foreground font-sans font-medium">{t("Continue")}</ColumnLabel>
      </LearnLink>
    </li>
  );
}

function NextColumn({ current }: { current: boolean }) {
  const t = useExtracted();
  const { exam, hrefs } = useExamScreen();
  const next = exam.nextMock;

  if (!next) {
    return null;
  }

  const label = t("Next mock exam, {count, plural, one {# question} other {# questions}}", {
    count: next.questions,
  });

  return (
    <li
      aria-current={current ? "step" : undefined}
      className={COLUMN_CLASS}
      data-slot="mock-column"
    >
      <LearnLink
        aria-label={label}
        className={COLUMN_BODY_CLASS}
        href={hrefs.challenge(next.planItemId)}
      >
        <ColumnLabel />
        <span className={cn(BAR_CLASS, "border-foreground/30 border-2 border-dashed")} />
        <ColumnLabel className={AXIS_LABEL_CLASS} />
      </LearnLink>
    </li>
  );
}

function ExamFlag() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const { exam } = useExamScreen();
  const [first] = exam.days;
  const day = first && !exam.namedMonth ? formatDate(first.date) : null;
  const date = day && exam.daysEstimated ? t("~{date}", { date: day }) : day;

  return (
    <li
      aria-hidden={date ? undefined : true}
      className="ms-auto flex max-w-1/3 shrink-0 flex-col items-center gap-1.5"
    >
      <ColumnLabel />
      <span className="flex h-24 items-end pb-5">
        <FlagIcon className="text-foreground size-5" />
      </span>
      <ColumnLabel className={AXIS_LABEL_CLASS}>{date}</ColumnLabel>
    </li>
  );
}

export function MockColumnsChart({ exam }: { exam: ExamView }) {
  const taken = exam.mocks.toSorted((one, other) => one.finishedAt.localeCompare(other.finishedAt));
  const running = exam.runningMocks;
  const labeled = taken.length + running.length + (exam.nextMock ? 1 : 0) <= LABELED_COLUMNS;

  return (
    <ol className="flex items-start gap-2.5" data-slot="mock-columns">
      {taken.map((mock, index) => (
        <TakenColumn
          key={mock.finishedAt}
          labeled={labeled || index === taken.length - 1}
          mock={mock}
        />
      ))}
      {running.map((mock) => (
        <RunningColumn key={mock.id} running={mock} />
      ))}
      <NextColumn current={running.length === 0} />
      {exam.days.length > 0 && <ExamFlag />}
    </ol>
  );
}

export function hasMockColumns(exam: ExamView): boolean {
  return exam.mocks.length > 0 || exam.runningMocks.length > 0 || exam.nextMock !== null;
}

export function MockColumns() {
  const t = useExtracted();
  const { exam } = useExamScreen();

  if (!hasMockColumns(exam)) {
    return null;
  }

  return (
    <PageSection aria-labelledby={TITLE_ID} data-slot="exam-mocks">
      <PageSectionHeader>
        <PageSectionTitle id={TITLE_ID}>{t("Mock exams")}</PageSectionTitle>
        {exam.mocks.length > 0 && (
          <PageSectionDetail>
            {exam.scoring.method === "net"
              ? t("Score")
              : t({
                  description: "[accuracy-rate] The share of answers that were correct.",
                  message: "Right answers",
                })}
          </PageSectionDetail>
        )}
      </PageSectionHeader>
      <MockColumnsChart exam={exam} />
    </PageSection>
  );
}
