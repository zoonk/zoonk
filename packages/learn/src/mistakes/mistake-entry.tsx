"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BusyContent, Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CircleDashedIcon,
  EyeIcon,
  HandIcon,
  LightbulbIcon,
  type LucideIcon,
  TimerIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { AnswerPair } from "../_components/answer-pair";
import { QuestionTitle } from "../_components/question-title";
import { StepOpenFailed } from "../_components/step-open-failed";
import { LearnLink } from "../learn-link";
import { ItemLine, ItemText } from "../questions/item-text";
import { useTrueFalseLabels } from "../questions/use-true-false-labels";
import { useSessionAction } from "../session/use-session-action";
import { MistakeStimulus } from "./mistake-stimulus";
import { type MistakeEntry } from "./mistakes-notebook";
import { useCauseLabel } from "./use-cause-label";

const CAUSE_ICON: Readonly<Record<NonNullable<MistakeEntry["cause"]> | "unsorted", LucideIcon>> = {
  gap: LightbulbIcon,
  guess: HandIcon,
  misread: EyeIcon,
  time: TimerIcon,
  trap: TriangleAlertIcon,
  unsorted: CircleDashedIcon,
};

/** A gap is something still to learn, so it gets the attention color; the others stay quiet. */
const CAUSE_TONE: Readonly<Record<NonNullable<MistakeEntry["cause"]>, string>> = {
  gap: "text-energy",
  guess: "text-muted-foreground",
  misread: "text-muted-foreground",
  time: "text-muted-foreground",
  trap: "text-muted-foreground",
};

function MistakeCauseLabel({ cause }: { cause: MistakeEntry["cause"] }) {
  const causeLabel = useCauseLabel();
  const CauseIcon = CAUSE_ICON[cause ?? "unsorted"];

  // A mistake nobody sorted yet has no tag: "not sorted" is the sorter's state, not the learner's.
  if (!cause) {
    return null;
  }

  return (
    <span
      className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"
      data-slot="mistake-cause"
    >
      <CauseIcon aria-hidden="true" className={cn("size-4", CAUSE_TONE[cause])} />
      {causeLabel(cause)}
    </span>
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

function OpenMistakeLessonButton({
  action,
  edge,
}: {
  action: () => Promise<boolean>;
  edge?: "start";
}) {
  const t = useExtracted();
  const { failed, isPending, run } = useSessionAction({ action });

  return (
    <form action={() => void run()} className="contents">
      <Button busy={isPending} edge={edge} size="sm" type="submit" variant="ghost">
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

  // Alone on its line, its words start on the column's edge like the text above.
  const edge = links.practiceSkill ? undefined : "start";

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
          className={buttonVariants({ edge, size: "sm", variant: "ghost" })}
          href={links.lesson}
          // The lesson may still be unwritten (it writes itself once opened), as in lesson lists.
          prefetch="auto"
        >
          <BusyContent>
            <BookOpenIcon aria-hidden="true" data-icon="inline-start" />
            {t("Open the lesson")}
          </BusyContent>
        </LearnLink>
      ) : (
        <OpenMistakeLessonButton action={openLesson} edge={edge} />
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
  const { snapshot } = mistake;
  const answer = answerText({ answer: snapshot.answer, format: snapshot.format });
  const correct = answerText({ answer: snapshot.correctAnswer, format: snapshot.format });

  return (
    <li
      className="border-border lg:max-w-column flex flex-col gap-3 border-t py-4 text-sm first:border-t-0 lg:first:pt-1"
      data-slot="mistake-entry"
      data-status={mistake.status}
    >
      <MistakeCauseLabel cause={mistake.cause} />

      <MistakeStimulus continued={continued} snapshot={snapshot} />

      <QuestionTitle heading={false} text={snapshot.question} />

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
