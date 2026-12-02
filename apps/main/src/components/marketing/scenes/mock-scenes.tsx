import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter, getTotalDurationLabel } from "@/lib/public/public-labels";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import {
  ArrowUpIcon,
  CalendarIcon,
  ChevronRightIcon,
  CoffeeIcon,
  FlagIcon,
  SparkleIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Fragment } from "react";
import {
  Kind,
  Mono,
  Readout,
  SceneBody,
  SceneCard,
  SceneHead,
  SceneRow,
  SceneRows,
  SceneTitle,
} from "./scene-kit";

/** A practice exam's result: the estimated range, each section, and what comes next. */
export async function MockResult() {
  const [t, { exam }] = await Promise.all([getExtracted(), getExampleSet()]);
  const { mock } = exam;
  const [first] = mock.scores;
  const sections = mock.total ? mock.scores : mock.scores.slice(1);

  return (
    <SceneCard>
      <SceneHead
        title={t({
          description: "An example practice exam's title; {exam} is the exam's name.",
          message: "Mock exam 2 · {exam}",
          values: { exam: mock.name },
        })}
      />
      <SceneBody>
        <Readout
          className="text-[2.75rem] sm:text-6xl"
          unit={t({ description: "Follows an estimated score range.", message: "estimated" })}
          value={mock.total ?? first.range}
        />
        {!mock.total && <p className="text-muted-foreground mt-1 text-sm">{first.label}</p>}
        {sections.length > 0 && (
          <div className="mt-6">
            <SceneTitle>{t("By section")}</SceneTitle>
            <SceneRows>
              {sections.map((score) => (
                <SceneRow
                  key={score.label}
                  lead={<span className="bg-foreground/60 size-2 rounded-full" />}
                  trail={<Mono className="text-foreground">{score.range}</Mono>}
                >
                  {score.label}
                </SceneRow>
              ))}
            </SceneRows>
          </div>
        )}
        <SceneRows className="mt-4 border-t">
          <SceneRow lead={<DoneMark className="size-3.5" />}>
            <b className="font-semibold">{t("Going well:")}</b>{" "}
            <span className="font-normal">{mock.firm.join(", ")}</span>
          </SceneRow>
          <SceneRow lead={<Kind kind="review" />}>
            <b className="font-semibold">{t("To review:")}</b>{" "}
            <span className="font-normal">{mock.review.join(", ")}</span>
          </SceneRow>
          <SceneRow lead={<Kind kind="mistakes" />}>
            {t({
              description: "A practice exam's result; {count} is a number of wrong answers.",
              message: "{count} mistakes saved for you to practice",
              values: { count: String(mock.mistakes) },
            })}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </SceneCard>
  );
}

/** A practice exam before it starts: its size, its clock and the parts it's made of. */
const BREAK_MINUTES = 10;

export async function MockStart() {
  const [t, { exam }, minutes] = await Promise.all([
    getExtracted(),
    getExampleSet(),
    getMinutesFormatter(),
  ]);

  const { mock } = exam;
  const duration = mock.minutes ? await getTotalDurationLabel(mock.minutes) : null;
  const partMinutes = mock.minutes ? Math.round(mock.minutes / mock.scores.length) : null;
  const formatPart = partMinutes ? await getTotalDurationLabel(partMinutes) : null;

  return (
    <SceneCard>
      <SceneHead
        title={t({
          description: "An example practice exam's title; {exam} is the exam's name.",
          message: "Mock exam 2 · {exam}",
          values: { exam: mock.name },
        })}
      />
      <SceneBody>
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {mock.questions && <span className="text-readout text-4xl">{mock.questions}</span>}
          {duration && <span className="text-readout text-4xl">{duration}</span>}
        </div>
        <div className="bg-muted mt-5 grid grid-cols-3 gap-1 rounded-lg p-1 text-center text-sm font-medium">
          <span className="bg-background rounded-md py-1.5 shadow-xs">{t("Full exam")}</span>
          <span className="text-muted-foreground py-1.5">{t("Half")}</span>
          <span className="text-muted-foreground py-1.5">{t("One subject")}</span>
        </div>
        <SceneRows className="mt-3">
          {mock.scores.map((score, index) => (
            <Fragment key={score.label}>
              {index > 0 && (
                <SceneRow
                  lead={
                    <CoffeeIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
                  }
                  muted
                  trail={<Mono>{minutes(BREAK_MINUTES)}</Mono>}
                >
                  {t("Break")}
                </SceneRow>
              )}
              <SceneRow lead={<Kind kind="mock" />} trail={formatPart && <Mono>{formatPart}</Mono>}>
                {score.label}
              </SceneRow>
            </Fragment>
          ))}
        </SceneRows>
        <span className="bg-primary text-primary-foreground mt-4 flex h-11 items-center justify-center rounded-lg text-sm font-medium">
          {t("Start")}
        </span>
      </SceneBody>
    </SceneCard>
  );
}

/** What a practice exam changed in the plan. */
export async function PlanAfterMock() {
  const [t, { exam }] = await Promise.all([getExtracted(), getExampleSet()]);

  return (
    <SceneCard>
      <SceneHead title={t("What changed after mock exam 2")} />
      <SceneBody className="py-2">
        <SceneRows>
          {exam.mock.review.map((topic, index) => (
            <SceneRow
              key={topic}
              lead={<ArrowUpIcon aria-hidden="true" className="text-muted-foreground size-3.5" />}
              trail={
                <span className="shrink-0 font-mono text-xs">
                  <s className="text-muted-foreground">
                    {index === 0
                      ? t({ description: "A week of a study plan.", message: "Week 6" })
                      : t({ description: "A week of a study plan.", message: "Week 5" })}
                  </s>{" "}
                  <span className="ms-1">{t("This week")}</span>
                </span>
              }
            >
              {topic}
            </SceneRow>
          ))}
          <SceneRow
            lead={<SparkleIcon aria-hidden="true" className="text-warning size-4" />}
            trail={<ChevronRightIcon aria-hidden="true" className="text-muted-foreground size-4" />}
          >
            {t("Skip 4 lessons you already know?")}
          </SceneRow>
          <SceneRow
            lead={<Kind kind="mistakes" />}
            trail={
              <span className="border-input inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium">
                {t("Practice")}
              </span>
            }
          >
            {t({
              description: "{count} is a number of wrong answers saved from a practice exam.",
              message: "{count} mistakes saved",
              values: { count: String(exam.mock.mistakes) },
            })}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </SceneCard>
  );
}

/** An example's practice exams so far, as the share of right answers. */
const MOCK_RESULTS = [{ value: 58 }, { value: 64 }, { value: 71 }];

/** The weeks between the next practice exam and the exam, drawn as ticks. */
const WEEKS_TO_EXAM = 5;

function MockBar({ label, value }: { label: string; value: number }) {
  return (
    <span className="flex w-12 shrink-0 flex-col items-center gap-1.5 sm:w-14">
      <Mono className="text-foreground">{`${value}%`}</Mono>
      <span className="bg-surface-3 relative block h-28 w-full overflow-hidden rounded-lg">
        <span
          className="bg-success absolute inset-x-0 bottom-0 rounded-lg"
          style={{ height: `${value}%` }}
        />
      </span>
      <Mono>{label}</Mono>
    </span>
  );
}

/** Each practice exam as a bar of right answers, the next one dashed, and the exam at the end. */
export async function MockTrend() {
  const [t, { exam }] = await Promise.all([getExtracted(), getExampleSet()]);

  return (
    <SceneCard>
      <SceneHead title={exam.headline} />
      <SceneBody>
        <SceneTitle trail={<Mono>{t("Right answers")}</Mono>}>{t("Mock exams")}</SceneTitle>
        <div className="mt-3 flex items-end gap-2">
          {MOCK_RESULTS.map((result, index) => (
            <MockBar key={result.value} label={String(index + 1)} value={result.value} />
          ))}
          <span className="flex w-12 shrink-0 flex-col items-center gap-1.5 sm:w-14">
            <Mono>{"\u00A0"}</Mono>
            <span className="border-input flex h-28 w-full items-end justify-center rounded-lg border border-dashed pb-2">
              <CalendarIcon aria-hidden="true" className="text-muted-foreground size-4" />
            </span>
            <Mono>
              {t({ description: "The next practice exam, under its bar.", message: "Next" })}
            </Mono>
          </span>
          <span className="flex grow items-end justify-between gap-1 pb-6">
            {Array.from({ length: WEEKS_TO_EXAM }, (_, week) => (
              <span
                className="bg-surface-3 h-9 w-1.5 rounded-full"
                // oxlint-disable-next-line react/no-array-index-key -- Drawn ticks never move.
                key={week}
              />
            ))}
          </span>
          <span className="flex shrink-0 flex-col items-center gap-1.5">
            <FlagIcon aria-hidden="true" className="mb-3 size-5" />
            <Mono>{t("Exam day")}</Mono>
          </span>
        </div>
      </SceneBody>
    </SceneCard>
  );
}
