"use client";

import { useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Code, Eye, Lightbulb } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";
import { AskTutorFace } from "../../questions/ask-tutor-face";
import { ActivityHintRow } from "../_components/activity-hint";

type Problem = Exclude<ActivityHintOutcome, { status: "hinted" | "alreadyAsked" }>;

export function HintNote({
  action,
  practice = false,
  checked,
  hint,
  problem,
}: {
  action?: React.ReactNode;
  checked: boolean;
  practice?: boolean;
  hint: string | null;
  problem: Problem | null;
}) {
  const t = useExtracted();
  const { buddy } = useLessonPlayerConfig();
  const identity = useTutorIdentity(buddy ?? null);
  const failed = problem?.status === "failed";
  const limit = useLiveLimit(failed ? null : problem);

  if (!action && !hint && !failed && !limit) {
    return null;
  }

  return (
    <div className={cn("flex flex-col", practice && "min-h-20", checked && "invisible")}>
      {/* Mounted while empty: a screen reader reads a line added to a live region it already knows. */}
      <div className="not-empty:mb-1" role="status">
        {limit && <LessonHelpLimitNotice limit={limit} />}
        {failed && (
          <p className="text-muted-foreground text-sm">
            {t("We couldn’t get a hint. Try again in a moment.")}
          </p>
        )}
        {!problem &&
          hint &&
          (practice ? (
            <div className="flex items-start gap-2.5 text-start text-sm leading-relaxed">
              <AskTutorFace identity={identity} />
              <p className="min-w-0 flex-1 wrap-anywhere">
                <LessonRichText text={hint} />
              </p>
            </div>
          ) : (
            <ActivityHintRow>
              <LessonRichText text={hint} />
            </ActivityHintRow>
          ))}
      </div>
      {action}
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
      className="relative self-start text-start"
      busy={loading}
      disabled={disabled}
      edge="start"
      icon={solution ? <SolutionIcon aria-hidden="true" /> : <Lightbulb aria-hidden="true" />}
      onClick={onClick}
      size="sm"
      variant="ghost"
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
