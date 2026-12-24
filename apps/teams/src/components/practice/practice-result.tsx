"use client";

import { getFirstName } from "@/lib/first-name";
import { type PracticeEnd, type SeenPractice } from "@zoonk/core/practice/see-practice";
import { Button } from "@zoonk/ui/components/button";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { GoalMark, OtherWords, QuietLine } from "./practice-parts";

type Line = SeenPractice["lines"][number];

/** "I didn't say that", beside each of their lines. */
type DropLine = { isBusy: boolean; onDrop: (position: number) => void };

function useEndTitle({
  end,
  isCall,
  name,
}: {
  end: PracticeEnd;
  isCall: boolean;
  name: string;
}): string {
  const t = useExtracted();

  if (end.how === "fedUp") {
    return isCall ? t("{name} hung up", { name }) : t("{name} left the chat", { name });
  }

  if (end.how === "outOfTime") {
    return t("{name} had to go", { name });
  }

  return (
    end.review?.title || (end.how === "agreed" ? t("{name} said yes", { name }) : t("You ended it"))
  );
}

function Moment({ lines, review }: { lines: readonly Line[]; review: PracticeEnd["review"] }) {
  const t = useExtracted();
  const said = lines.filter(({ isDropped }) => !isDropped);
  const index = said.findIndex(({ position }) => position === review?.moment);
  const line = said[index];
  const before = said[index - 1];

  if (!review || !line) {
    return null;
  }

  return (
    <>
      <section className="ring-border flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-inset">
        <h2 className="text-sm font-semibold">
          {t({
            description: "Title over the two lines of a practice where it went well or wrong.",
            message: "The moment",
          })}
        </h2>
        <div className="flex flex-col gap-3">
          {before && <OtherWords words={before.words} />}
          <LearnerBubble>{line.words || "…"}</LearnerBubble>
        </div>
        {review.note && <p className="text-muted-foreground text-sm">{review.note}</p>}
      </section>
      <section className="flex flex-col gap-1.5">
        <h2 className="text-sm font-semibold">
          {t({ description: "Title over one sentence to say next time.", message: "Try this" })}
        </h2>
        <p className="text-xl leading-7 font-semibold tracking-tight text-balance">
          {review.tryThis}
        </p>
      </section>
    </>
  );
}

function MomentSkeleton() {
  return (
    <div className="ring-border flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-inset">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-5 w-3/5" />
      <Skeleton className="h-10 w-2/5 self-end rounded-xl" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  );
}

function WholeTalk({
  drop,
  isCall,
  lines,
}: {
  drop?: DropLine;
  isCall: boolean;
  lines: readonly Line[];
}) {
  const t = useExtracted();

  return (
    <Disclosure
      summary={
        isCall
          ? t({
              description: "Opens every line of a practice by phone.",
              message: "The whole call",
            })
          : t({ description: "Opens every line of a practice.", message: "The whole chat" })
      }
    >
      <div className="flex flex-col gap-4 pt-3">
        {lines.map(({ isDropped, position, side, words }) =>
          side === "person" ? (
            <div className="flex flex-col items-end gap-1" key={position}>
              <LearnerBubble className={cn(isDropped && "line-through opacity-60")}>
                {words || "…"}
              </LearnerBubble>
              {drop && !isDropped && (
                <Button
                  disabled={drop.isBusy}
                  onClick={() => drop.onDrop(position)}
                  size="xs"
                  variant="ghost"
                >
                  {t({
                    description: "[button] Takes out a line of a practice that was heard wrong.",
                    message: "I didn’t say that",
                  })}
                </Button>
              )}
            </div>
          ) : (
            <OtherWords key={position} words={words} />
          ),
        )}
      </div>
    </Disclosure>
  );
}

/** What anybody sees of how it went: what they did, what the other person hid and the moment that turned it. */
export function PracticeResult({
  children,
  drop,
  end,
  isReviewing,
  note,
  onReview,
  practice: { channel, lines, person },
}: {
  /** What this place offers over the whole chat, such as showing it to somebody. */
  children?: React.ReactNode;
  drop?: DropLine;
  end: PracticeEnd;
  isReviewing: boolean;
  /** Under the title. */
  note: string;
  onReview: () => void;
  practice: SeenPractice;
}) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const isCall = channel === "phone";
  const heading = useEndTitle({ end, isCall, name });
  const hasSaid = lines.some(({ side }) => side === "person");

  return (
    <>
      <header className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-title text-balance">{heading}</h1>
          <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>{note}</QuietLine>
        </div>
        {end.goals.length > 0 && (
          <ul className="flex flex-col gap-3">
            {end.goals.map(({ goal, isDone }) => (
              <li className="flex items-center gap-3" key={goal}>
                <GoalMark isDone={isDone} label={isDone ? t("Done") : t("Not yet")} />
                <span className={cn(!isDone && "text-muted-foreground")}>{goal}</span>
              </li>
            ))}
          </ul>
        )}
      </header>

      {end.hid && (
        <section className="bg-muted flex flex-col gap-2 rounded-2xl p-5">
          <h2 className="text-sm font-semibold">
            {t({
              description:
                "Title over a secret, after a practice ends. {name} is the invented person somebody practices with, such as Diane.",
              message: "What {name} didn’t tell you",
              values: { name },
            })}
          </h2>
          <p>{end.hid}</p>
        </section>
      )}

      {isReviewing ? <MomentSkeleton /> : <Moment lines={lines} review={end.review} />}

      {!isReviewing && !end.review && hasSaid && (
        <Button className="self-start" onClick={onReview} variant="outline">
          {t({
            description: "[button] Opens the lines where a practice started to go well or wrong.",
            message: "Show me the moment it turned",
          })}
        </Button>
      )}

      {children}

      {lines.length > 0 && <WholeTalk drop={drop} isCall={isCall} lines={lines} />}
    </>
  );
}
