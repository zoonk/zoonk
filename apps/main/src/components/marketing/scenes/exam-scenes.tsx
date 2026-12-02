import { getAppLocale } from "@/i18n/locale";
import { getExampleExamDate, getExampleSet } from "@/lib/public/examples/get-example-set";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronDownIcon, RotateCcwIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ExampleDayCard } from "../example-card";
import { toExampleSteps } from "../example-steps";
import {
  Mono,
  Readout,
  SceneBar,
  SceneBody,
  SceneCard,
  SceneHead,
  SceneRow,
  SceneRows,
  SceneTitle,
  TodoMark,
  WrongMark,
  getSceneCalendar,
} from "./scene-kit";

/** The days left and the exam's date, or the count of topics for an exam with no shared date. */
export async function ExamCountdown({ size = "text-5xl" }: { size?: string }) {
  const [t, locale, examDate, { exam }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getExampleExamDate(),
    getExampleSet(),
  ]);

  if (!examDate) {
    return (
      <Readout
        className={size}
        unit={t({ description: "Follows a number of an exam's topics.", message: "topics" })}
        value={String(exam.topics.length)}
      />
    );
  }

  return (
    <div className="flex items-end justify-between gap-4">
      <Readout
        className={size}
        unit={t({ description: "Follows a number of days until an exam.", message: "days left" })}
        value={String(examDate.daysLeft)}
      />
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
          <span className="w-24 shrink-0 sm:w-32">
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

/** The exam's subjects, each with how much of it is studied, and one subject's topics. */
export async function ExamSubjects() {
  const [t, { exam }] = await Promise.all([getExtracted(), getExampleSet()]);
  const [firm] = exam.mock.firm;
  const [review] = exam.mock.review;

  const later = exam.topics.find(
    (topic) => !exam.mock.firm.includes(topic) && !exam.mock.review.includes(topic),
  );

  return (
    <SceneCard>
      <SceneHead title={exam.headline} />
      <SceneBody>
        <ExamCountdown />
        <div className="mt-7">
          <SceneTitle trail={<Mono>{t("Studied")}</Mono>}>{t("By subject")}</SceneTitle>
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
    </SceneCard>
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

/** The notebook: a mistake's three states, and the mistakes still to fix. */
export async function MistakeNotebook({ rows }: { rows?: readonly string[] }) {
  const [t, { exam }, calendar] = await Promise.all([
    getExtracted(),
    getExampleSet(),
    getSceneCalendar(),
  ]);

  const titles = rows ?? exam.mock.review;

  return (
    <SceneCard>
      <SceneHead title={t("Mistakes notebook")} />
      <SceneBody>
        <ol className="relative flex items-start">
          <span className="bg-border absolute inset-x-[16%] top-5.5 h-px" />
          <LifeStep
            label={t("Missed")}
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
            label={t("Fixed")}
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
          <Readout
            unit={t({ description: "Follows a number of mistakes.", message: "to fix" })}
            value={String(titles.length + 1)}
          />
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
    </SceneCard>
  );
}
