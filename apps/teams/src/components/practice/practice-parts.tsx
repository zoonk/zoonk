import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What's in a talk's bar on the same edges as the talk, which has a column of its own from a laptop up. */
export const TALK_BAR_CLASS = "lg:max-w-column w-full lg:mx-auto lg:px-4";

function GoalMark({ isDone }: { isDone: boolean }) {
  const t = useExtracted();

  return (
    <span
      aria-label={
        isDone
          ? t({
              description: "[completion-status] Somebody did this.",
              id: "studyItemDone",
              message: "Done",
            })
          : t({
              description: "[goal-status] Somebody hasn't done it, or hasn't passed it, so far.",
              id: "notYet",
              message: "Not yet",
            })
      }
      className={cn(
        "flex size-5.5 shrink-0 items-center justify-center rounded-full",
        isDone ? "bg-success text-background" : "ring-foreground/25 ring-[1.5px] ring-inset",
      )}
      role="img"
    >
      {isDone && <CheckIcon aria-hidden="true" className="size-3.5 stroke-3" />}
    </span>
  );
}

/** The three things a good conversation has, each checked or not. */
export function Goals({ goals }: { goals: readonly { goal: string; isDone: boolean }[] }) {
  return (
    <ul className="flex w-full flex-col gap-3.5">
      {goals.map(({ goal, isDone }) => (
        <li className="flex items-center gap-3.5" key={goal}>
          <GoalMark isDone={isDone} />
          {goal}
        </li>
      ))}
    </ul>
  );
}

/** The same three before anybody tried: what to aim for. */
export function GoalsToReach({
  children,
  goals,
}: {
  /** One small thing beside a goal. */
  children?: (goal: string) => React.ReactNode;
  goals: readonly string[];
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over three things whoever practices should do.",
          message: "What good looks like",
        })}
      </PageSectionTitle>
      <ul className="flex flex-col gap-3">
        {goals.map((goal) => (
          <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5" key={goal}>
            <TargetIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
            {goal}
            {children?.(goal)}
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

/** What whoever practices said. */
export function YourWords({ className, ...props }: React.ComponentProps<typeof LearnerBubble>) {
  return (
    <LearnerBubble
      className={cn("bg-primary text-primary-foreground rounded-2xl px-4 py-2.5", className)}
      {...props}
    />
  );
}

/** What the other person said, a bubble for each thing they sent. */
export function TheirWords({ words }: { words: string }) {
  return (
    <div className="text-reading flex max-w-[80%] flex-col items-start gap-1.5 self-start leading-normal">
      {words.split("\n").map((message, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- The messages of one line never move.
        <p className="bg-muted rounded-2xl px-4 py-2.5 wrap-break-word" key={index}>
          {message}
        </p>
      ))}
    </div>
  );
}

export function QuietLine({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <p className="text-muted-foreground flex items-center gap-3 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      {children}
    </p>
  );
}
