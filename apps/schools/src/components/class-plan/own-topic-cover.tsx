"use client";

import { getPlanPath } from "@/lib/library-paths";
import { planOwnTopicAction } from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useMakeFromWords } from "../library/library-search";
import { getKindPicture } from "../look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";
import { useTimeName } from "../plan/pick-time";
import { usePlanReasons } from "../plan/use-plan-reasons";

/** What they typed, on the class's calendar as it is, or as a lesson made for them. */
export function OwnTopicCover({
  className,
  classSubjectId,
  gradeKey,
  time,
  title,
  today,
}: {
  className: string;
  classSubjectId: string;
  /** Null for the whole class. */
  gradeKey: string | null;
  time: { day: string; slot: number; starts: string | null };
  title: string;
  today: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const make = useMakeFromWords();
  const nameTime = useTimeName(today);
  const { change, pending } = useChange(usePlanReasons());
  const { day, slot } = time;

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <>
            {/* oxlint-disable-next-line zoonk/main-action-in-bar -- On the page's cover. */}
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => planOwnTopicAction({ classSubjectId, day, gradeKey, slot, title }), {
                  onDone: ({ sessionId }) => router.push(getPlanPath(sessionId)),
                })
              }
              size="lg"
            >
              {t({ description: "[button] Plans a class.", message: "Plan it" })}
            </EnterButton>
            {make && (
              <Button
                className={cn(ON_COVER_CLASS)}
                disabled={pending}
                onClick={make}
                size="lg"
                variant="outline"
              >
                {t({
                  description: "[button] Has students' lessons written on what a teacher typed.",
                  message: "Make a lesson about it",
                })}
              </Button>
            )}
          </>
        }
        line={`${className}, ${nameTime(time)}`}
        picture={getKindPicture("plan")}
        title={title}
      />
    </CoverShelf>
  );
}
