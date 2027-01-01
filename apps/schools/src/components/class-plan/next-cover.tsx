"use client";

import { getAnotherTopicPath } from "@/lib/library-paths";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { getKindPicture, getSubjectPicture } from "../look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";
import { useTimeName } from "../plan/pick-time";
import { PlanItButton } from "../plan/plan-it-button";
import { type PlanTrack } from "./pick-subject";

/** The class's next empty time with the topic that comes next, a press from having its plan. */
export function NextCover({
  hasLessons,
  languages,
  next,
  time,
  today,
  track,
}: {
  /** Without our library there's nothing to write, only a topic to put on the calendar. */
  hasLessons: boolean;
  /** The school's. */
  languages: readonly string[];
  /** Null where nothing of a curriculum comes next. */
  next: Pick<PlanList["suggested"][number], "item"> | null;
  time: PlanList["free"][number]["time"] | null;
  today: string;
  track: PlanTrack;
}) {
  const t = useExtracted();
  const nameTime = useTimeName(today);
  const { classId, classSubjectId, isOneOfSeveral, subjectKey } = track;
  const gradeKey = isOneOfSeveral ? track.gradeKey : null;
  const at = time ? { day: time.day, slot: time.slot } : {};
  const another = getAnotherTopicPath({ classId, gradeKey, subjectId: classSubjectId, ...at });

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
              {t({ description: "[button] Plans a class.", message: "Plan it" })}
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

  const { id: itemId, picture, title } = next.item;
  const isWritten = next.item.isWritten || !hasLessons;

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <>
            <PlanItButton
              classSubjectId={classSubjectId}
              gradeKey={gradeKey}
              isWritten={isWritten}
              itemId={itemId}
              time={time}
            />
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
