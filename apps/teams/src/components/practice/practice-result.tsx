"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { type PracticeEnd, type SeenPractice } from "@zoonk/core/practice/see-practice";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { Goals } from "./practice-parts";

const FACE = 132;

function useEndTitle({ end, isCall, name }: { end: PracticeEnd; isCall: boolean; name: string }) {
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

function NextTime({
  end,
  hasSaid,
  isReviewing,
  onReview,
}: {
  end: PracticeEnd;
  hasSaid: boolean;
  isReviewing: boolean;
  onReview: () => void;
}) {
  const t = useExtracted();

  const title = t({
    description: "Over one sentence: what to do differently the next time somebody practices.",
    message: "Next time",
  });

  if (!isReviewing && !end.review) {
    return (
      hasSaid && (
        <Button onClick={onReview} variant="outline">
          {t({
            description:
              "A button, after a practice whose advice didn't load: asks again for what to do next time.",
            message: "What to do next time",
          })}
        </Button>
      )
    );
  }

  return (
    <section
      aria-busy={isReviewing}
      className="bg-muted flex min-h-20 w-full flex-col justify-center gap-1 rounded-2xl px-5 py-4 text-start"
    >
      <h2 className="text-muted-foreground text-sm">{title}</h2>
      {isReviewing ? (
        <Skeleton className="h-5 w-4/5" />
      ) : (
        <p className="font-medium text-pretty">{end.review?.tryThis}</p>
      )}
    </section>
  );
}

/** How they left, what came of it and one thing for next time. All it says is whoever practiced's alone. */
export function PracticeResult({
  children,
  end,
  isReviewing,
  onReview,
  practice: { channel, lines, mood, person },
}: {
  /** One quiet line under what came of it. */
  children?: React.ReactNode;
  end: PracticeEnd;
  isReviewing: boolean;
  onReview: () => void;
  practice: SeenPractice;
}) {
  const title = useEndTitle({ end, isCall: channel === "phone", name: getFirstName(person.name) });

  return (
    <div className="flex flex-col items-center gap-8 pt-2 lg:my-auto">
      <div className="flex flex-col items-center gap-5 text-center">
        <PracticeFace mood={mood} person={person} size={FACE} />
        <header className="flex flex-col items-center gap-2">
          <h1 className="text-title text-balance">{title}</h1>
          {children}
        </header>
      </div>
      {end.goals.length > 0 && <Goals goals={end.goals} />}
      <NextTime
        end={end}
        hasSaid={lines.some(({ side }) => side === "person")}
        isReviewing={isReviewing}
        onReview={onReview}
      />
    </div>
  );
}
