import { ProductWindow } from "@/components/public/product-window";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter, getTotalDurationLabel } from "@/lib/public/public-labels";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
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
import { Kind, Mono, SceneBody, SceneHead, SceneRow, SceneRows, SceneTitle } from "./scene-kit";

export async function MockResult() {
  const [t, { exam }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);
  const { mock } = exam;
  const [first] = mock.scores;
  const sections = mock.total ? mock.scores : mock.scores.slice(1);

  return (
    <ProductWindow>
      <SceneHead
        title={t({
          description: "An example practice exam's title; {exam} is the exam's name.",
          message: "Mock exam 2 · {exam}",
          values: { exam: mock.name },
        })}
      />
      <SceneBody>
        <BigQuantity className="text-[2.75rem] sm:text-6xl">
          {t({
            description:
              "A practice exam's estimated score range, such as “450–570 estimated”: the range drawn large, the word small beside it.",
            message: "{range} estimated",
            values: { range: mock.total ?? first.range },
          })}
        </BigQuantity>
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
    </ProductWindow>
  );
}

const BREAK_MINUTES = 10;

export async function MockStart() {
  const [t, { exam }, minutes] = await Promise.all([
    getExtracted("marketing"),
    getExampleSet(),
    getMinutesFormatter(),
  ]);

  const { mock } = exam;
  const duration = mock.minutes ? await getTotalDurationLabel(mock.minutes) : null;
  const partMinutes = mock.minutes ? Math.round(mock.minutes / mock.scores.length) : null;
  const formatPart = partMinutes ? await getTotalDurationLabel(partMinutes) : null;

  return (
    <ProductWindow>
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
        <span className="ring-input text-foreground mt-4 flex h-11 items-center justify-center rounded-lg text-sm font-medium ring-1 ring-inset">
          {t({
            description: "[start-button] The Start button on the example practice exam.",
            message: "Start",
          })}
        </span>
      </SceneBody>
    </ProductWindow>
  );
}

export async function PlanAfterMock() {
  const [t, { exam }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);

  return (
    <ProductWindow>
      <SceneHead title={t("What changed after mock exam 2")} />
      <SceneBody className="py-2">
        <SceneRows>
          {exam.mock.review.map((topic) => (
            <SceneRow
              key={topic}
              lead={<ArrowUpIcon aria-hidden="true" className="text-muted-foreground size-3.5" />}
            >
              {topic}
              <span className="mt-0.5 block font-mono text-xs font-normal">
                <s className="text-muted-foreground">
                  {t({
                    description: "When a topic was going to come up in a study plan, struck out.",
                    message: "Later",
                  })}
                </s>{" "}
                <span className="ms-1">
                  {t({
                    description: "When a topic comes up in a study plan: it's the next one.",
                    message: "Up next",
                  })}
                </span>
              </span>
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
                {t({
                  description: "[action] Button to practice mistakes saved from a mock exam.",
                  message: "Practice",
                })}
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
    </ProductWindow>
  );
}

const MOCK_RESULTS = [{ value: 58 }, { value: 64 }, { value: 71 }];

const WEEKS_TO_EXAM = 5;

function MockBar({ label, value }: { label: string; value: number }) {
  return (
    <span className="flex w-9 shrink-0 flex-col items-center gap-1.5 sm:w-14">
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

export async function MockTrend() {
  const [t, { exam }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);

  return (
    <ProductWindow>
      <SceneHead title={exam.headline} />
      <SceneBody>
        <SceneTitle
          trail={
            <Mono>
              {t({
                description: "[accuracy-rate] The share of answers that were correct.",
                message: "Right answers",
              })}
            </Mono>
          }
        >
          {t("Mock exams")}
        </SceneTitle>
        <div className="mt-3 flex items-end gap-2">
          {MOCK_RESULTS.map((result, index) => (
            <MockBar key={result.value} label={String(index + 1)} value={result.value} />
          ))}
          <span className="flex w-9 shrink-0 flex-col items-center gap-1.5 sm:w-14">
            <Mono>{"\u00A0"}</Mono>
            <span className="border-input flex h-28 w-full items-end justify-center rounded-lg border border-dashed pb-2">
              <CalendarIcon aria-hidden="true" className="text-muted-foreground size-4" />
            </span>
            <Mono>
              {t({
                description:
                  "[exam-label] Labels the bar of the practice exam still to come, as in “the next one”, not a button that moves on. It agrees with the word for a practice exam: German “Nächste”, since “Probeprüfung” is feminine.",
                id: "mockTrendNext",
                message: "Next",
              })}
            </Mono>
          </span>
          <span className="grow sm:hidden" />
          <span className="hidden grow items-end justify-between gap-1 pb-6 sm:flex">
            {Array.from({ length: WEEKS_TO_EXAM }, (_, week) => (
              <span className="bg-surface-3 h-9 w-1.5 rounded-full" key={week} />
            ))}
          </span>
          <span className="flex shrink-0 flex-col items-center gap-1.5">
            <FlagIcon aria-hidden="true" className="mb-3 size-5" />
            <Mono className="max-w-20 text-center hyphens-auto">{t("Exam day")}</Mono>
          </span>
        </div>
      </SceneBody>
    </ProductWindow>
  );
}
