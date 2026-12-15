"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BusyContent, Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CheckIcon,
  EyeIcon,
  HandIcon,
  LightbulbIcon,
  type LucideIcon,
  TimerIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { AnswerPair } from "../_components/answer-pair";
import { Eyebrow } from "../_components/eyebrow";
import { QuestionTitle } from "../_components/question-title";
import { StepOpenFailed } from "../_components/step-open-failed";
import { TITLE_ROW_CLASS } from "../_components/title-row";
import { useFormatMomentDate } from "../_utils/iso-date";
import { LearnLink } from "../learn-link";
import { ItemLine, ItemText } from "../questions/item-text";
import { useTrueFalseLabels } from "../questions/use-true-false-labels";
import { useSessionAction } from "../session/use-session-action";
import { MistakeStimulus } from "./mistake-stimulus";
import { type MistakeEntry } from "./mistakes-notebook";
import { useCauseLabel } from "./use-cause-label";

const CAUSE_ICON: Readonly<Record<NonNullable<MistakeEntry["cause"]>, LucideIcon>> = {
  gap: LightbulbIcon,
  guess: HandIcon,
  misread: EyeIcon,
  time: TimerIcon,
  trap: TriangleAlertIcon,
};

function MistakeCauseLabel({ cause }: { cause: MistakeEntry["cause"] }) {
  const causeLabel = useCauseLabel();

  if (!cause) {
    return null;
  }

  const CauseIcon = CAUSE_ICON[cause];

  return (
    <Eyebrow className="bg-muted ring-0" icon={<CauseIcon aria-hidden="true" />}>
      {causeLabel(cause)}
    </Eyebrow>
  );
}

/**
 * Words the learner typed or said are plain text, as is a typed question's accepted answer, so
 * `__init__` keeps its underscores; other answers are item text with their formulas.
 */
const WRITTEN_ANSWER_FORMATS = new Set(["spoken", "spokenAnswer", "typed", "typedAnswer"]);

type MistakeEntryLinks = { lesson: string | null; practiceSkill: string | null };

export function getMistakeEntryLinks({
  hrefs,
  mistake,
}: {
  hrefs: { lesson: string; practice: string };
  mistake: MistakeEntry;
}): MistakeEntryLinks {
  const skillId = mistake.practiceAvailable ? mistake.skill?.id : undefined;

  return {
    lesson: mistake.lesson ? `${hrefs.lesson}/${mistake.lesson.id}` : null,
    practiceSkill: skillId ? `${hrefs.practice}?${new URLSearchParams({ skill: skillId })}` : null,
  };
}

function OpenMistakeLessonButton({ action }: { action: () => Promise<boolean> }) {
  const t = useExtracted();
  const { failed, isPending, run } = useSessionAction({ action });

  return (
    <form action={run} className="contents">
      <Button busy={isPending} icon={<BookOpenIcon />} size="sm" type="submit" variant="outline">
        {t("Open the lesson")}
      </Button>
      {failed && <StepOpenFailed className="w-full" />}
    </form>
  );
}

function MistakeEntryActions({
  links,
  openLesson,
}: {
  links: MistakeEntryLinks;
  openLesson: () => Promise<boolean>;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1" data-slot="mistake-entry-actions">
      {links.practiceSkill && (
        <LearnLink
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={links.practiceSkill}
          // Practice picks a fresh set of mistakes when it opens, so it isn't prefetched.
          prefetch={false}
        >
          {t("Practice this topic")}
        </LearnLink>
      )}

      {links.lesson ? (
        <LearnLink
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={links.lesson}
          // The lesson may still be unwritten (it writes itself once opened), as in lesson lists.
          prefetch="auto"
        >
          <BusyContent icon={<BookOpenIcon />}>{t("Open the lesson")}</BusyContent>
        </LearnLink>
      ) : (
        <OpenMistakeLessonButton action={openLesson} />
      )}
    </div>
  );
}

export function MistakeEntryCard({
  continued = false,
  links,
  mistake,
  openLesson,
  trueFalseLabels,
}: {
  continued?: boolean;
  links: MistakeEntryLinks;
  mistake: MistakeEntry;
  openLesson: (mistakeId: string) => Promise<boolean>;
  trueFalseLabels: TrueFalseLabels;
}) {
  const { answerText } = useTrueFalseLabels(trueFalseLabels);
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { snapshot } = mistake;
  const fixed = mistake.status === "fixed";
  const date = fixed && mistake.fixedAt ? mistake.fixedAt : mistake.createdAt;
  const answer = fixed ? null : answerText({ answer: snapshot.answer, format: snapshot.format });
  const correct = answerText({ answer: snapshot.correctAnswer, format: snapshot.format });

  return (
    <li
      className="border-border lg:max-w-column flex flex-col gap-3 border-t py-4 text-sm first:border-t-0 lg:first:pt-1"
      data-slot="mistake-entry"
      data-status={mistake.status}
    >
      <div className={cn(TITLE_ROW_CLASS, "text-muted-foreground text-xs")}>
        <div>
          <MistakeCauseLabel cause={mistake.cause} />
        </div>
        <time className="font-mono tabular-nums" dateTime={date.toISOString()}>
          {formatDate(date)}
        </time>
      </div>

      <MistakeStimulus continued={continued} snapshot={snapshot} />

      <QuestionTitle heading={false} text={snapshot.question} />

      {fixed && !correct && (
        <Eyebrow icon={<CheckIcon aria-hidden="true" />} tone="success">
          {t({
            description: "[mistake-status] A mistake the learner fixed in practice.",
            message: "Fixed",
          })}
        </Eyebrow>
      )}

      {(answer || correct) && (
        <AnswerPair
          right={correct && (snapshot.format === "typed" ? correct : <ItemLine text={correct} />)}
          yours={
            answer &&
            (WRITTEN_ANSWER_FORMATS.has(snapshot.format ?? "") ? (
              answer
            ) : (
              <ItemLine text={answer} />
            ))
          }
        />
      )}

      {snapshot.explanation && (
        <ItemText className="text-muted-foreground leading-relaxed" text={snapshot.explanation} />
      )}

      <MistakeEntryActions links={links} openLesson={() => openLesson(mistake.id)} />
    </li>
  );
}
