import { ProductWindow } from "@/components/public/product-window";
import { getAppLocale } from "@/i18n/locale";
import { getExampleExamDate, getExampleSet } from "@/lib/public/examples/get-example-set";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronDownIcon, RotateCcwIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ExampleDayCard } from "../example-card";
import { toExampleSteps } from "../example-steps";
import {
  Mono,
  SceneBar,
  SceneBody,
  SceneHead,
  SceneRow,
  SceneRows,
  SceneTitle,
  TodoMark,
  WrongMark,
  getSceneCalendar,
} from "./scene-kit";

async function ExamCountdown({ size = "text-5xl" }: { size?: string }) {
  const [t, locale, examDate, { exam }] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleExamDate(),
    getExampleSet(),
  ]);

  if (!examDate) {
    return (
      <BigQuantity className={size}>
        {t({
          description: "How many topics an exam covers: the number drawn large.",
          message: "{count, plural, one {# topic} other {# topics}}",
          values: { count: exam.topics.length },
        })}
      </BigQuantity>
    );
  }

  return (
    <div className="flex items-end justify-between gap-4">
      <BigQuantity className={size}>
        {t({
          description: "The days until an exam: the number drawn large.",
          message: "{days, plural, one {# day left} other {# days left}}",
          values: { days: examDate.daysLeft },
        })}
      </BigQuantity>
      <DateLeaf isoDate={examDate.isoDate} locale={locale} />
    </div>
  );
}

export async function ExamDay() {
  const { exam } = await getExampleSet();
  return <ExampleDayCard steps={toExampleSteps(exam.day)} title={exam.headline} />;
}

/** How much of each subject an example plan has studied, 0 to 1. */
const SUBJECT_SHARES = [{ share: 0.38 }, { share: 0.52 }, { share: 0.27 }];
const OTHER_SUBJECT_SHARE = 0.3;
const PERCENT = 100;

function SubjectRow({ label, share }: { label: string; share: number }) {
  return (
    <SceneRow
      lead={<span className="bg-foreground/60 size-2 rounded-full" />}
      trail={
        <>
          <span className="w-14 shrink-0 min-[22.5rem]:w-24 sm:w-32">
            <SceneBar share={share} />
          </span>
          <Mono className="w-9 text-end">{`${Math.round(share * PERCENT)}%`}</Mono>
        </>
      }
    >
      {label}
    </SceneRow>
  );
}

export async function ExamSubjects() {
  const [t, { exam }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);
  const [firm] = exam.mock.firm;
  const [review] = exam.mock.review;

  const later = exam.topics.find(
    (topic) => !exam.mock.firm.includes(topic) && !exam.mock.review.includes(topic),
  );

  return (
    <ProductWindow>
      <SceneHead title={exam.headline} />
      <SceneBody>
        <ExamCountdown />
        <div className="mt-7">
          <SceneTitle
            trail={
              <Mono>
                {t({
                  description: "[coverage-label] Label for material covered by studying.",
                  message: "Studied",
                })}
              </Mono>
            }
          >
            {t("By subject")}
          </SceneTitle>
          <SceneRows>
            {exam.mock.scores.map((score, index) => (
              <SubjectRow
                key={score.label}
                label={score.label}
                share={SUBJECT_SHARES[index]?.share ?? OTHER_SUBJECT_SHARE}
              />
            ))}
          </SceneRows>
        </div>
        <SceneRows className="mt-4 border-t pt-1">
          <SceneRow
            lead={<DoneMark className="size-3.5" />}
            muted
            trail={<Mono>{t("8 lessons")}</Mono>}
          >
            {firm}
          </SceneRow>
          <SceneRow lead={<StatusMark status="next" />} trail={<Mono>{t("5 lessons")}</Mono>}>
            {review}
          </SceneRow>
          {later && (
            <SceneRow lead={<TodoMark />} muted trail={<Mono>{t("9 lessons")}</Mono>}>
              {later}
            </SceneRow>
          )}
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

const MONDAY = 1;
const THURSDAY = 4;

function LifeStep({
  label,
  mark,
  ring,
  when,
}: {
  label: string;
  mark: React.ReactNode;
  ring: string;
  when: string;
}) {
  return (
    <li className="flex flex-1 flex-col items-center gap-2 text-center">
      <span
        className={cn(
          "bg-card relative z-10 flex size-11 items-center justify-center rounded-full ring-[1.5px] ring-inset",
          ring,
        )}
      >
        {mark}
      </span>
      <span className="text-sm leading-4 font-semibold">{label}</span>
      <Mono>{when}</Mono>
    </li>
  );
}

export async function MistakeNotebook({ rows }: { rows?: readonly string[] }) {
  const [t, { exam }, calendar] = await Promise.all([
    getExtracted("marketing"),
    getExampleSet(),
    getSceneCalendar(),
  ]);

  const titles = rows ?? exam.mock.review;

  return (
    <ProductWindow>
      <SceneHead title={t("Mistakes notebook")} />
      <SceneBody>
        <ol className="relative flex items-start">
          <span className="bg-border absolute inset-x-[16%] top-5.5 h-px" />
          <LifeStep
            label={t({
              description:
                "[wrong-answer] An incorrectly answered question in the mistakes notebook timeline.",
              message: "Missed",
            })}
            mark={<WrongMark className="size-5" />}
            ring="ring-destructive/60"
            when={calendar.day(MONDAY)}
          />
          <LifeStep
            label={t("Comes back")}
            mark={<RotateCcwIcon aria-hidden="true" className="text-kind-review size-5" />}
            ring="ring-warning/60"
            when={calendar.day(THURSDAY)}
          />
          <LifeStep
            label={t({
              description:
                "[mistake-status] Status confirming that one mistake has been corrected.",
              message: "Fixed",
            })}
            mark={
              <span className="bg-success flex size-11 items-center justify-center rounded-full">
                <DoneMark className="size-5 text-white" />
              </span>
            }
            ring="ring-transparent"
            when={calendar.day(THURSDAY)}
          />
        </ol>
        <div className="mt-7 flex items-end justify-between border-t pt-5">
          <BigQuantity className="text-4xl">
            {t({
              description: "How many mistakes are still to fix: the number drawn large.",
              message: "{count, plural, one {# to fix} other {# to fix}}",
              values: { count: titles.length + 1 },
            })}
          </BigQuantity>
          <Mono>{t("1 fixed")}</Mono>
        </div>
        <div className="mt-2.5 flex gap-0.5">
          <span className="rounded-meter bg-success h-2 flex-1" />
          {[...titles, "one more"].map((title) => (
            <span className="rounded-meter bg-destructive/70 h-2 flex-1" key={title} />
          ))}
        </div>
        <SceneRows className="mt-3">
          {titles.map((title) => (
            <SceneRow
              key={title}
              lead={<WrongMark />}
              trail={
                <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4" />
              }
            >
              {title}
            </SceneRow>
          ))}
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}
