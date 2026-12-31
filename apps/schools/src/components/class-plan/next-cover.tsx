"use client";

import { getAnotherTopicPath } from "@/lib/library-paths";
import { planItemAction } from "@/lib/plan-actions";
import { getPlanPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { getKindPicture, getSubjectPicture } from "../look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";
import { useTimeName } from "../plan/pick-time";
import { usePlanReasons } from "../plan/use-plan-reasons";
import { type PlanTrack } from "./pick-subject";

/** The class's next empty time with the topic that comes next, a press from having its plan. */
export function NextCover({
  languages,
  next,
  time,
  today,
  track,
}: {
  /** The school's. */
  languages: readonly string[];
  /** Null where nothing of a curriculum comes next. */
  next: Pick<PlanList["suggested"][number], "item"> | null;
  time: PlanList["free"][number]["time"] | null;
  today: string;
  track: PlanTrack;
}) {
  const t = useExtracted();
  const router = useRouter();
  const nameTime = useTimeName(today);
  const { change, pending } = useChange(usePlanReasons());
  const { classId, classSubjectId, isOneOfSeveral, subjectKey } = track;
  const gradeKey = isOneOfSeveral ? track.gradeKey : null;
  const at = time ? { day: time.day, slot: time.slot } : {};
  const another = getAnotherTopicPath({ classId, gradeKey, subjectId: classSubjectId, ...at });
  const planIt = t({ description: "[button] Plans a class.", message: "Plan it" });

  const when =
    time &&
    t({
      description: "When a class would have a topic. {when} is a day and time: Friday at 9:00.",
      message: "For {when}",
      values: { when: nameTime(time) },
    });

  if (!next) {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            // oxlint-disable-next-line zoonk/main-action-in-bar -- On the page's cover.
            <EnterLink href={another} size="lg">
              {planIt}
            </EnterLink>
          }
          line={when}
          picture={getKindPicture("plan")}
          title={t({
            description: "Over the next class a teacher hasn't planned yet.",
            message: "What’s next?",
          })}
        />
      </CoverShelf>
    );
  }

  const { id: itemId, isWritten, picture, title } = next.item;

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <>
            {/* oxlint-disable-next-line zoonk/main-action-in-bar -- On the page's cover. */}
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => planItemAction({ ...at, classSubjectId, gradeKey, itemId }), {
                  onDone: ({ sessionId }) => router.push(getPlanPath(sessionId)),
                })
              }
              size="lg"
            >
              {isWritten
                ? planIt
                : t({
                    description: "[button] Has a topic's plan and lessons written.",
                    message: "Make it for me",
                  })}
            </EnterButton>
            <LearnLink
              className={cn(buttonVariants({ size: "lg", variant: "outline" }), ON_COVER_CLASS)}
              href={another}
            >
              {t({
                description: "[button] Picks something else for a class than what comes next.",
                message: "Another topic",
              })}
            </LearnLink>
          </>
        }
        ground={isWritten ? "next" : "unwritten"}
        line={[when, !isWritten && t("Takes about 10 minutes")].filter(Boolean).join(". ")}
        picture={picture ?? getSubjectPicture({ languages, subjectKey })}
        title={title}
      />
    </CoverShelf>
  );
}
