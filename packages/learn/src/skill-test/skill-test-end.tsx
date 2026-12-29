"use client";

import { type SkillTestResult } from "@zoonk/core/skill-tests/skill-test-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useCelebration } from "@zoonk/ui/hooks/use-celebration";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { QuestionMainAction } from "../_components/question-actions";
import { ChangeSaveError } from "../_components/save-error";
import { Stage, StageObject, StageTitle } from "../_components/stage";
import { StepCard } from "../_components/step-card";
import { SURFACE_CLASS } from "../_components/surface";
import { TaskActions } from "../_components/task-layout";
import { useAppLocale } from "../_utils/locale";
import { useSkillName } from "../language/_utils/use-skill-name";
import { LearnLink } from "../learn-link";
import { DoneSound } from "../session/story/result-story";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { QuestionMeter } from "./question-meter";
import { useSkillTestName } from "./skill-test-names";
import { type SkillTestPerson, type SkillTestView } from "./skill-test-types";
import { toLocalDay } from "./to-local-day";

/** The skill as people will see it on the page, with the check it just got. */
function TestedCard({
  person,
  testedAt,
  view,
}: {
  person: SkillTestPerson;
  testedAt: string;
  view: SkillTestView;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const arrives = useCelebration();
  const { level, title } = useSkillTestName()(view);
  const day = toLocalDay(testedAt);

  const facts = [
    level,
    t({ description: "On somebody's skill: they passed its test on Zoonk.", message: "Tested" }),
    // Kept on one line: a short month and its year can meet the card's edge.
    formatIsoDate({
      isoDate: day,
      locale,
      role: "rowMonth",
      today: day,
      year: "always",
    }).replaceAll(" ", "\u00A0"),
  ];

  return (
    <div
      className={cn(
        SURFACE_CLASS,
        "flex w-full max-w-80 flex-col gap-6 p-5 text-left lg:max-w-104 lg:gap-7 lg:p-7",
      )}
    >
      <span className="flex items-center gap-2.5">
        <PersonAvatar className="size-7" person={person} />
        <span className="min-w-0 text-sm font-medium wrap-anywhere">{person.name}</span>
      </span>
      <span className="flex items-center gap-4 lg:gap-5">
        <span
          className={cn(
            "bg-success text-background flex size-14 shrink-0 items-center justify-center rounded-full lg:size-16",
            arrives && "animate-settle",
          )}
        >
          <CheckIcon aria-hidden="true" className="size-7 lg:size-8" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xl leading-6 font-semibold tracking-tight wrap-anywhere lg:text-2xl lg:leading-7">
            {title}
          </span>
          <span className="text-muted-foreground text-sm" suppressHydrationWarning>
            {facts.join(" · ")}
          </span>
        </span>
      </span>
    </div>
  );
}

const LEAVE_CLASS = cn(buttonVariants({ size: "xl", variant: "outline" }), "shrink-0 max-lg:px-4");

function SkillTestPassed({
  exitHref,
  onShow,
  person,
  testedAt,
  view,
}: {
  exitHref: string;
  /** False when the page didn't take it. */
  onShow: () => Promise<boolean>;
  person: SkillTestPerson;
  testedAt: string;
  view: SkillTestView;
}) {
  const t = useExtracted();
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const show = () =>
    startTransition(async () => {
      setFailed(!(await onShow().catch(() => false)));
    });

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      fit="always"
      footer={
        <TaskActions
          secondary={
            <LearnLink className={LEAVE_CLASS} href={exitHref}>
              {t("Not now")}
            </LearnLink>
          }
        >
          <QuestionMainAction action="continue" busy={isPending} onPress={show}>
            {t({
              description:
                "After somebody passed a skill's test: puts it, with its check, on their own page. A button.",
              message: "Show on my page",
            })}
          </QuestionMainAction>
        </TaskActions>
      }
      footerNote={failed && !isPending && <ChangeSaveError />}
    >
      <DoneSound />
      <Stage>
        <StageObject>
          <TestedCard person={person} testedAt={testedAt} view={view} />
        </StageObject>
        <StageTitle>{t("You passed")}</StageTitle>
      </Stage>
    </TaskFrame>
  );
}

function TopicsToGo({ topics }: { topics: SkillTestResult["topics"] }) {
  const t = useExtracted();

  return (
    <ListGroup className="w-full">
      {topics.map(({ lessonCount, lessonId, name, skillId }) => {
        const words = (
          <ListRowBody className="py-3.5">
            <ListRowContent>
              <ListRowTitle className="text-base">{name}</ListRowTitle>
            </ListRowContent>
            {lessonCount > 0 && (
              <ListRowTrailing className="text-sm">
                {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessonCount })}
              </ListRowTrailing>
            )}
          </ListRowBody>
        );

        return lessonId ? (
          <ListRowLink href={`/learn/${lessonId}`} key={skillId}>
            {words}
          </ListRowLink>
        ) : (
          <ListRow key={skillId}>{words}</ListRow>
        );
      })}
    </ListGroup>
  );
}

function SkillsToGo({ skills }: { skills: SkillTestResult["skills"] }) {
  const getName = useSkillName();

  return (
    <ListGroup as="ul" className="w-full">
      {skills.map((skill) => (
        <li className="py-3.5 text-base font-medium" key={skill}>
          {getName(skill)}
        </li>
      ))}
    </ListGroup>
  );
}

function NextTry({ retryAt }: { retryAt: string }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <div className="flex items-center gap-4" suppressHydrationWarning>
      <DateLeaf isoDate={toLocalDay(retryAt)} locale={locale} />
      <span className="flex flex-col gap-0.5">
        <span className="text-base font-medium">
          {t({
            description: "Beside a date: when somebody can take a test again.",
            message: "Your next try",
          })}
        </span>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "Under “Your next try”: that test won't repeat this one's questions.",
            message: "New questions",
          })}
        </span>
      </span>
    </div>
  );
}

/** What's left to learn, each a way in, how far a pass was, and the day the next try opens. */
function SkillTestNotYet({
  exitHref,
  onLearn,
  result,
}: {
  exitHref: string;
  /** Goes on with the plan they have for it, or starts one, where no topic opens a lesson. */
  onLearn: (goalId: string | null) => void;
  result: SkillTestResult;
}) {
  const t = useExtracted();
  const { retryAt, score, skills, topics } = result;
  const count = topics.length + skills.length;
  const first = topics.find((topic) => topic.lessonId !== null);

  const startLearning = t({
    description: "After a test somebody didn't pass: opens the first lesson on what's left.",
    message: "Start learning",
  });

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={
        <TaskActions>
          {first ? (
            <TaskMainLink href={`/learn/${first.lessonId}`}>{startLearning}</TaskMainLink>
          ) : (
            <TaskMainButton onClick={() => onLearn(result.goalId)}>{startLearning}</TaskMainButton>
          )}
        </TaskActions>
      }
    >
      <StepCard className="gap-7 pt-4 lg:pt-10">
        <h1 className="flex flex-col gap-1">
          <span className="text-readout text-7xl leading-none">{count}</span>
          <span className="text-title">
            {topics.length > 0
              ? t({
                  description:
                    "[under-its-number] The number is drawn above and never repeated here: how many topics somebody still has to learn to pass a test.",
                  message: "{count, plural, one {topic to go} other {topics to go}}",
                  values: { count },
                })
              : t({
                  description:
                    "[under-its-number] The number is drawn above and never repeated here: how many of reading, listening, writing and speaking somebody still has to reach a language level in.",
                  message: "{count, plural, one {skill to go} other {skills to go}}",
                  values: { count },
                })}
          </span>
        </h1>
        {score && <QuestionMeter {...score} />}
        {topics.length > 0 ? <TopicsToGo topics={topics} /> : <SkillsToGo skills={skills} />}
        {retryAt && <NextTry retryAt={retryAt} />}
      </StepCard>
    </TaskFrame>
  );
}

export function SkillTestEnd({
  exitHref,
  onLearn,
  onShow,
  person,
  result,
  view,
}: {
  exitHref: string;
  onLearn: (goalId: string | null) => void;
  onShow: () => Promise<boolean>;
  person: SkillTestPerson;
  result: SkillTestResult;
  view: SkillTestView;
}) {
  return result.testedAt ? (
    <SkillTestPassed
      exitHref={exitHref}
      onShow={onShow}
      person={person}
      testedAt={result.testedAt}
      view={view}
    />
  ) : (
    <SkillTestNotYet exitHref={exitHref} onLearn={onLearn} result={result} />
  );
}
