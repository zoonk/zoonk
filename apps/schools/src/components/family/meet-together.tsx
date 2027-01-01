"use client";

import { bookTogetherAction } from "@/lib/family-actions";
import { getTalkPath } from "@/lib/family-paths";
import { showSchoolMoment } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type listMeetingsTogether } from "@zoonk/core/schools/meetings/book-meeting";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { ON_COVER_CLASS } from "../look/school-cover";
import { MeetingPlace } from "./meeting-place";
import { QuestionPanel } from "./question-panel";
import { type ShownSchool } from "./school-line";

export type MeetingPick = z.output<typeof listMeetingsTogether.output>[number];

/** Every teacher who wants to talk, one after the other on one trip, booked with one press. */
export function MeetTogether({
  pager,
  picks,
  school,
}: {
  pager: React.ReactNode;
  picks: readonly MeetingPick[];
  school: ShownSchool | undefined;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const { change, pending } = useChange({
    taken: t("Someone just took one of those times. Look again."),
  });

  const ordered = picks.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  const [first, ...rest] = ordered;

  if (!first) {
    return null;
  }

  const question = t({
    description: "Asks a parent to take one time with each teacher, on one day.",
    message: "Meet {count, plural, one {# teacher} other {# teachers}} on {day}?",
    values: {
      count: ordered.length,
      day: showSchoolMoment({
        at: first.startsAt,
        locale,
        role: "sentence",
        timeZone: first.timeZone,
        weekday: true,
      }).day,
    },
  });

  const times = ordered.map((pick) => ({
    ...pick,
    time: showSchoolMoment({ at: pick.startsAt, locale, timeZone: pick.timeZone }).time,
    who: t({
      description:
        "One meeting of several: {teacher} is who it's with, and {child} the child it's about.",
      message: "{teacher}, about {child}",
      values: { child: pick.child, teacher: pick.teacher },
    }),
  }));

  return (
    <QuestionPanel
      asker={school?.name ?? ""}
      from={null}
      heard={times.map(({ time, who }) => `${time}, ${who}`)}
      language={locale}
      question={question}
      school={school}
    >
      <div className="flex max-w-xl flex-col gap-5">
        <FaceStack
          isNamed
          people={ordered.map(({ deliveryId, teacher }) => ({ id: deliveryId, name: teacher }))}
          size={40}
        />
        <ul className="flex flex-col gap-1">
          {times.map(({ deliveryId, how, place, time, who }) => (
            <li className="flex min-h-11 items-start gap-5 py-1.5" key={deliveryId}>
              <span className="min-w-20 text-lg font-semibold tabular-nums">{time}</span>
              <span className="flex min-w-0 flex-col">
                <span className="text-lg wrap-anywhere">{who}</span>
                <MeetingPlace how={how} place={place} />
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-3">
          <Button
            busy={pending}
            className={cn(ON_COVER_CLASS, "min-h-16 text-lg")}
            onClick={() =>
              change(() =>
                bookTogetherAction({
                  deliveryId: first.deliveryId,
                  others: rest.map(({ deliveryId, slotId }) => ({ deliveryId, slotId })),
                  slotId: first.slotId,
                }),
              )
            }
            size="lg"
            variant="outline"
          >
            {t({
              description: "[button] Takes every suggested time for a family's meetings.",
              message: "Book them all",
            })}
          </Button>
          <LearnLink
            className={cn(
              buttonVariants({ size: "lg", variant: "outline" }),
              ON_COVER_CLASS,
              "min-h-16 text-lg",
            )}
            href={getTalkPath(first.deliveryId)}
          >
            {t({
              description:
                "[button] In place of the times suggested for several meetings: opens the first one, to pick another.",
              message: "Choose other times",
            })}
          </LearnLink>
        </div>
        <span className="ms-auto empty:hidden sm:-ms-1 sm:me-auto">{pager}</span>
      </div>
    </QuestionPanel>
  );
}
