"use client";

import { type SkillTestOptions } from "@zoonk/core/skill-tests/skill-test-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { MeterPart, MeterParts, MeterTick } from "@zoonk/ui/components/meter";
import { Switch } from "@zoonk/ui/components/switch";
import { formatMinutes } from "@zoonk/utils/duration";
import { BookOpenIcon, type LucideIcon, MicIcon, PenLineIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { TaskActions } from "../_components/task-layout";
import { useAppLocale } from "../_utils/locale";
import { useExamQuestionCount } from "../exam/use-exam-question-count";
import { type GenerationRun } from "../generation/generation-run";
import { GenerationWait } from "../generation/generation-wait";
import { TaskFrame, TaskMainLink } from "../shell/task-frame";
import { useSkillTestName } from "./skill-test-names";
import { type SkillTestRefusal, StartActions } from "./skill-test-start-actions";
import { type SkillTestOption } from "./skill-test-types";
import { toLocalDay } from "./to-local-day";

const SECONDS_PER_MINUTE = 60;

type Rules = SkillTestOptions["passRules"];

function useMinutes() {
  const locale = useAppLocale();
  return (minutes: number) => formatMinutes({ locale, minutes });
}

function PartRow({
  children,
  icon: Icon,
  title,
}: {
  children: React.ReactNode;
  icon?: LucideIcon;
  title: React.ReactNode;
}) {
  return (
    <ListRow className="items-center">
      {Icon && (
        <ListRowIcon className="size-5 [&_svg]:size-5">
          <Icon />
        </ListRowIcon>
      )}
      <ListRowContent className="py-3.5">
        <ListRowTitle className="text-base">{title}</ListRowTitle>
      </ListRowContent>
      {children}
    </ListRow>
  );
}

/** A part for every question, and a notch where a pass is. Nothing is done yet, so nothing is blue. */
function CourseSize({ questions, toPass }: { questions: number; toPass: number }) {
  const t = useExtracted();
  const toQuestions = useExamQuestionCount();

  return (
    <div className="border-border flex flex-col gap-3 border-b pb-5">
      <div className="relative">
        <MeterParts className="h-3">
          {Array.from({ length: questions }, (_, index) => (
            <MeterPart key={index} />
          ))}
        </MeterParts>
        <MeterTick share={toPass / questions} />
      </div>
      <div className="flex items-baseline justify-between gap-4 text-base">
        <span className="font-medium">
          {toQuestions(questions)}
        </span>
        <span className="text-muted-foreground">
          {t({
            description: "Beside “24 questions”, before a test: how many right answers pass it.",
            message: "{count, number} to pass",
            values: { count: toPass },
          })}
        </span>
      </div>
    </div>
  );
}

function LanguageParts({ rules, words }: { rules: Rules; words: number }) {
  const t = useExtracted();
  const toQuestions = useExamQuestionCount();
  const toMinutes = useMinutes();

  return (
    <>
      <PartRow icon={BookOpenIcon} title={t("Read and listen")}>
        <ListRowTrailing className="text-sm">
          {toQuestions(rules.questionsPerSkill * 2)}
        </ListRowTrailing>
      </PartRow>
      <PartRow icon={PenLineIcon} title={t("Write")}>
        <ListRowTrailing className="text-sm">
          {t("{count, plural, one {# word} other {# words}}", { count: words })}
        </ListRowTrailing>
      </PartRow>
      <PartRow icon={MicIcon} title={t("Talk")}>
        <ListRowTrailing className="text-sm">
          {toMinutes(rules.callSeconds / SECONDS_PER_MINUTE)}
        </ListRowTrailing>
      </PartRow>
    </>
  );
}

/** Already passed, or before the next try's day: the date, and nothing to start. */
function NotNow({ exitHref, option }: { exitHref: string; option: SkillTestOption }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { level, title } = useSkillTestName()(option);
  const day = option.testedAt ?? option.retryAt;

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={
        <TaskActions>
          <TaskMainLink href={exitHref} toApp>
            {t("Back")}
          </TaskMainLink>
        </TaskActions>
      }
    >
      <StepCard className="gap-8 pt-4 lg:pt-10">
        <StepTitle className="max-w-full wrap-anywhere">
          {title} <span className="text-muted-foreground">{level}</span>
        </StepTitle>
        {day && (
          <div className="flex items-center gap-4" suppressHydrationWarning>
            <DateLeaf isoDate={toLocalDay(day)} locale={locale} />
            <span className="text-base font-medium">
              {option.testedAt ? t("You passed") : t("Your next try")}
            </span>
          </div>
        )}
      </StepCard>
    </TaskFrame>
  );
}

/** Before the clock starts: how long, how much, and the one thing worth choosing first. */
export function SkillTestStart({
  exitHref,
  moreTime,
  onStart,
  option,
  refusal,
  rules,
  run,
  starting,
}: {
  exitHref: string;
  /** On already for a learner who told us about a condition. */
  moreTime: boolean;
  onStart: (moreTime: boolean) => void;
  option: SkillTestOption;
  refusal: SkillTestRefusal | null;
  rules: Rules;
  /** The questions being written; null once they are. */
  run: GenerationRun | null;
  starting: boolean;
}) {
  const t = useExtracted();
  const toMinutes = useMinutes();
  const switchId = useId();
  const [hasMoreTime, setHasMoreTime] = useState(moreTime);
  const { level, title } = useSkillTestName()(option);
  const isLanguage = option.target.kind === "languageLevel";
  const canStart = !option.testedAt && !option.retryAt;

  if (!canStart) {
    return <NotNow exitHref={exitHref} option={option} />;
  }

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={
        run?.status === "failed" ? null : (
          <StartActions
            isLanguage={isLanguage}
            isWriting={run !== null}
            onStart={() => onStart(hasMoreTime)}
            refusal={refusal}
            starting={starting}
          />
        )
      }
    >
      <StepCard className="gap-8 pt-4 lg:pt-10">
        <StepHeader className="w-full gap-2">
          <StepTitle className="max-w-full wrap-anywhere">
            {title} <span className="text-muted-foreground">{level}</span>
          </StepTitle>
          <StepDetail>
            {t({
              description:
                "Under a test's name, before it starts: no help from anyone or anything, and its time doesn't pause.",
              message: "On your own. Once you start, the clock runs.",
            })}
          </StepDetail>
        </StepHeader>

        <BigQuantity className="text-7xl leading-none">
          {toMinutes(hasMoreTime ? rules.extendedMinutes : rules.minutes)}
        </BigQuantity>

        <div className="flex w-full flex-col">
          {!isLanguage && <CourseSize questions={rules.courseQuestions} toPass={rules.course} />}
          <ListGroup>
            {isLanguage && option.writingWords !== null && (
              <LanguageParts rules={rules} words={option.writingWords} />
            )}
            <PartRow
              icon={isLanguage ? TimerIcon : undefined}
              title={
                <label htmlFor={switchId}>
                  {t({
                    description: "A switch before a test: doubles its time, for who needs it.",
                    message: "More time",
                  })}
                </label>
              }
            >
              <ListRowTrailing className="text-sm">
                {toMinutes(rules.extendedMinutes)}
              </ListRowTrailing>
              <Switch checked={hasMoreTime} id={switchId} onCheckedChange={setHasMoreTime} />
            </PartRow>
          </ListGroup>
        </div>

        {run && (
          <div className="w-full">
            <GenerationWait kind="skillTestQuestions" run={run} />
          </div>
        )}
      </StepCard>
    </TaskFrame>
  );
}
