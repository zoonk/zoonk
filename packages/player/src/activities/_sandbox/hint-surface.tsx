"use client";

import { useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Code, Eye, Lightbulb } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { LESSON_CONTENT_ID } from "../../lesson/_utils/lesson-focus";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";
import { AskTutorFace } from "../../questions/ask-tutor-face";
import { ActivityHintRow } from "../_components/activity-hint";

type Problem = Exclude<ActivityHintOutcome, { status: "hinted" | "alreadyAsked" }>;

function showHint(row: HTMLElement) {
  const scroller = row.closest(`#${LESSON_CONTENT_ID}`);

  if (!scroller) {
    return;
  }

  const bar = scroller.querySelector('[data-slot="bottom-bar"]');
  const bottom = bar?.getBoundingClientRect().top ?? scroller.getBoundingClientRect().bottom;
  const needed = row.getBoundingClientRect().bottom - bottom;

  if (needed > 0) {
    scroller.scrollBy({ top: needed });
  }
}

export function HintNote({
  action,
  practice = false,
  checked,
  held,
  hint,
  problem,
}: {
  action?: React.ReactNode;
  checked: boolean;
  practice?: boolean;
  held: boolean;
  hint: string | null;
  problem: Problem | null;
}) {
  const t = useExtracted();
  const { buddy } = useLessonPlayerConfig();
  const identity = useTutorIdentity(buddy ?? null);
  const row = useRef<HTMLDivElement>(null);
  const failed = problem?.status === "failed";
  const limit = useLiveLimit(failed ? null : problem);

  useEffect(() => {
    if (!checked && (hint || problem) && row.current) {
      row.current.style.minHeight = `${row.current.getBoundingClientRect().height}px`;

      if (!practice) {
        showHint(row.current);
      }
    }
  }, [checked, hint, problem, practice]);

  if (!held && !hint && !failed && !limit) {
    return action ?? null;
  }

  if (practice && hint && !problem && !checked) {
    const note = (
      <div className="flex max-h-[32dvh] items-start gap-2.5 overflow-y-auto text-start text-sm leading-relaxed">
        <AskTutorFace identity={identity} />
        <p className="min-w-0 flex-1 wrap-anywhere">
          <LessonRichText text={hint} />
        </p>
      </div>
    );

    return (
      <MainActionInBar
        note={
          <div className="max-w-column mx-auto flex w-full flex-col gap-1">
            {note}
            {action}
          </div>
        }
      >
        {null}
      </MainActionInBar>
    );
  }

  return (
    <div ref={row} className={cn("min-h-10", checked && "invisible")} role="status">
      {limit && <LessonHelpLimitNotice limit={limit} />}
      {failed && (
        <p className="text-muted-foreground text-sm">
          {t("We couldn’t get a hint. Try again in a moment.")}
        </p>
      )}
      {!problem && hint && (
        <ActivityHintRow>
          <LessonRichText text={hint} />
        </ActivityHintRow>
      )}
    </div>
  );
}

export function HintButton({
  practice = false,
  disabled,
  loading,
  offer,
  onClick,
  solution,
}: {
  disabled: boolean;
  practice?: boolean;
  loading: boolean;
  offer: boolean;
  onClick: () => void;
  solution: boolean;
}) {
  const t = useExtracted();
  const SolutionIcon = practice ? Eye : Code;

  return (
    <Button
      className={cn("relative text-start", practice ? "self-start" : "flex-1")}
      busy={loading}
      disabled={disabled}
      icon={solution ? <SolutionIcon aria-hidden="true" /> : <Lightbulb aria-hidden="true" />}
      onClick={onClick}
      size={practice ? "sm" : "lg"}
      variant={practice ? "ghost" : "outline"}
    >
      <span className="grid *:col-start-1 *:row-start-1">
        <span className={cn(solution && "invisible")}>{t("Hint")}</span>
        <span className={cn(!solution && "invisible")}>
          {practice ? t("Show solution") : t("Solution")}
        </span>
      </span>
      {offer && (
        <span
          aria-hidden="true"
          className="bg-selected absolute top-1 right-1 size-2 rounded-full"
          data-slot="hint-offer"
        />
      )}
    </Button>
  );
}
