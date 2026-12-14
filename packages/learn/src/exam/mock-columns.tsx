"use client";

import {
  type ExamMockSummary,
  type ExamRunningMock,
  type ExamView,
} from "@zoonk/core/exams/view/exam-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { isInAnotherYear } from "@zoonk/utils/calendar-day";
import { FlagIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import {
  useFormatIsoDate,
  useFormatMomentDate,
  useIsoToday,
  useMomentDays,
} from "../_utils/iso-date";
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

const AXIS_LABEL_CLASS = "h-auto min-h-5 flex-col justify-start pt-0.5";

/**
 * A day under the chart in figures ("28/03"), so it fits under its column in any language, and its
 * year on a line of its own once it isn't this year's.
 */
function useAxisDate() {
  const formatDate = useFormatIsoDate();
  const today = useIsoToday();

  return (isoDate: string): { day: string; year: string | null } => ({
    day: formatDate(isoDate, "axis"),
    year: isInAnotherYear({ isoDate, today }) ? formatDate(isoDate, "year") : null,
  });
}

function AxisDate({ day, year }: { day: string; year: string | null }) {
  return (
    <>
      <span>{day}</span> {year && <span>{year}</span>}
    </>
  );
}

const COLUMN_BODY_CLASS = "group/column flex w-full flex-col items-center gap-1.5 outline-none";

const BAR_CLASS =
  "relative flex h-24 w-full min-w-3 items-end overflow-hidden rounded-lg transition-[outline] group-focus-visible/column:outline-ring/60 group-focus-visible/column:outline-3 group-hover/column:brightness-95";

/**
 * In a crowded row only the newest column keeps its words, wider than the column: they end on its
 * edge and run back over the unlabeled columns, never into the next column's words. A running mock
 * after it takes the axis there with "Continue", and the newest's date stays in its spoken name.
 */
const CROWDED_PERCENT_CLASS = "w-full justify-end";
const CROWDED_DATE_CLASS = "w-full items-end";

function TakenColumn({
  crowded,
  dated,
  labeled,
  mock,
}: {
  crowded: boolean;
  dated: boolean;
  labeled: boolean;
  mock: ExamMockSummary;
}) {
  const t = useExtracted();
  const { hrefs } = useExamScreen();
  const formatDay = useFormatMomentDate();
  const axisDate = useAxisDate();
  const { dayOf } = useMomentDays();
  const share = getMockShare(mock);
  const percent = `${Math.round(share * PERCENT)}%`;
  const axis = labeled && dated ? axisDate(dayOf(mock.finishedAt)) : null;
  const date = axis ? [axis.day, axis.year].filter(Boolean).join(" ") : formatDay(mock.finishedAt);
  const subject = getMockSubject(mock);
  const name = t("Mock exam {number}", { number: String(mock.number) });
  const label = [name, subject, percent, date].filter(Boolean).join(", ");

  const content = (
    <>
      <ColumnLabel
        className={cn("text-foreground font-sans font-medium", crowded && CROWDED_PERCENT_CLASS)}
      >
        {labeled && percent}
      </ColumnLabel>
      <span className={cn(BAR_CLASS, "bg-muted")}>
        <span
          className="bg-success w-full rounded-lg"
          style={{ height: `${Math.max(share * PERCENT, LEAST_FILL)}%` }}
        />
      </span>
      <ColumnLabel className={cn(AXIS_LABEL_CLASS, crowded && CROWDED_DATE_CLASS)}>
        {axis && <AxisDate {...axis} />}
      </ColumnLabel>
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

function RunningColumn({ crowded, running }: { crowded: boolean; running: ExamRunningMock }) {
  const t = useExtracted();
  const title = useMockTitle();
  const { hrefs } = useExamScreen();

  const resume = t("Continue");

  const progress = t("{answered, number} of {total, number} answered", {
    answered: running.answered,
    total: running.questions,
  });

  const label = [resume, title(running), progress].join(", ");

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
        <ColumnLabel
          className={cn("text-foreground font-sans font-medium", crowded && CROWDED_PERCENT_CLASS)}
        >
          {resume}
        </ColumnLabel>
      </LearnLink>
    </li>
  );
}

function ExamFlag() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const axisDate = useAxisDate();
  const { exam } = useExamScreen();
  const [first] = exam.days;
  const shown = first && !exam.namedMonth ? first.date : null;
  const day = shown ? formatDate(shown) : null;
  const spoken = day && exam.daysEstimated ? t("~{date}", { date: day }) : day;
  const axis = shown ? axisDate(shown) : null;

  return (
    <li
      aria-hidden={spoken ? undefined : true}
      className="ms-auto flex max-w-1/3 shrink-0 flex-col items-center gap-1.5"
    >
      <ColumnLabel />
      <span className="flex h-24 items-end pb-5">
        <FlagIcon className="text-foreground size-5" />
      </span>
      <ColumnLabel className={AXIS_LABEL_CLASS}>
        {axis && (
          <>
            <span aria-hidden="true" className="contents">
              <AxisDate
                day={exam.daysEstimated ? t("~{date}", { date: axis.day }) : axis.day}
                year={axis.year}
              />
            </span>
            <span className="sr-only">{spoken}</span>
          </>
        )}
      </ColumnLabel>
    </li>
  );
}

export function useRightAnswers() {
  const t = useExtracted();

  return t({
    description: "[accuracy-rate] The share of answers that were correct.",
    message: "Right answers",
  });
}

export function MockColumnsChart({ exam }: { exam: ExamView }) {
  const t = useExtracted();
  const rightAnswers = useRightAnswers();
  const taken = exam.mocks.toSorted((one, other) => one.finishedAt.localeCompare(other.finishedAt));
  const running = exam.runningMocks;
  const labeled = taken.length + running.length <= LABELED_COLUMNS;

  return (
    <div className="flex flex-col gap-1">
      {taken.length > 0 && (
        <p className="text-muted-foreground text-sm">
          {taken.every((mock) => mock.scoring === "net") ? t("Score") : rightAnswers}
        </p>
      )}
      <ol className="flex items-start gap-2.5" data-slot="mock-columns">
        {taken.map((mock, index) => (
          <TakenColumn
            key={mock.finishedAt}
            crowded={!labeled}
            dated={labeled || running.length === 0}
            labeled={labeled || index === taken.length - 1}
            mock={mock}
          />
        ))}
        {running.map((mock) => (
          <RunningColumn crowded={!labeled} key={mock.id} running={mock} />
        ))}
        {exam.days.length > 0 && <ExamFlag />}
      </ol>
    </div>
  );
}

export function hasMockColumns(exam: ExamView): boolean {
  return exam.mocks.length > 0 || exam.runningMocks.length > 0;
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
      </PageSectionHeader>
      <MockColumnsChart exam={exam} />
    </PageSection>
  );
}
