import { ProductWindow } from "@/components/public/product-window";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter, getTotalDurationLabel } from "@/lib/public/public-labels";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { ArrowUpIcon, ChevronRightIcon, CoffeeIcon, SparkleIcon } from "lucide-react";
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
