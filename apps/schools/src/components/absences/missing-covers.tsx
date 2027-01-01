"use client";

import { getAbsencePath } from "@/lib/absence-paths";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";
import { CallLink } from "./call-link";
import { findNextPhone } from "./next-phone";
import { useAwayWords } from "./use-away-words";

/**
 * A child nobody has heard from, as the first thing on a page. In the alarm's own amber once nobody knows where they
 * are, and in the soft one before that.
 */
export function AwayCover({
  absence,
  isFirst,
  isOwnPage = false,
  schoolId,
  timeZone,
  today,
}: {
  absence: WaitingAbsence;
  /** It has the page's one black button. */
  isFirst: boolean;
  /** The page is headed by their face, so the cover has the call in its place. */
  isOwnPage?: boolean;
  schoolId: string;
  timeZone: string;
  today: string;
}) {
  const t = useExtracted();
  const sayAway = useAwayWords({ timeZone, today });
  const { absenceId, calls, firstName, name, personId, state } = absence;
  const next = findNextPhone(absence);
  const caller = calls.find(({ isYou }) => !isYou);
  const isOwn = isFirst && !caller;

  const open = (
    <LearnLink
      className={cn(
        buttonVariants({ size: "lg", variant: isOwn ? "default" : "outline" }),
        !isOwn && ON_COVER_CLASS,
      )}
      href={getAbsencePath({ absenceId, schoolId })}
    >
      {t({
        description:
          "[button] Under “Where is Omar?”: opens what's known of a child nobody has heard from.",
        message: "Find out",
      })}
    </LearnLink>
  );

  return (
    <SchoolCover
      actions={
        next && isFirst && calls.length === 0 && state !== "toRead" ? (
          <CallLink absence={absence} phone={next} schoolId={schoolId} />
        ) : (
          open
        )
      }
      {...(isOwnPage
        ? { picture: getKindPicture("call") }
        : { art: <CoverFaces people={[{ id: personId, name }]} /> })}
      ground={state === "alarm" ? "alarm" : "needed"}
      line={
        caller
          ? t({
              description: "Somebody at school said they're calling a child's family.",
              message: "{name} is calling",
              values: { name: caller.name },
            })
          : sayAway(absence)
      }
      title={t({
        description: "A child isn't at school and nobody said why.",
        message: "Where is {name}?",
        values: { name: firstName },
      })}
    />
  );
}

/** Every child nobody can find, side by side and never behind "more". Whoever nobody is calling comes first. */
export function MissingCovers({
  absences,
  ...place
}: {
  absences: readonly WaitingAbsence[];
  schoolId: string;
  timeZone: string;
  today: string;
}) {
  return (
    <div
      className={cn("grid gap-4", absences.length > 1 && "lg:grid-cols-2")}
      data-slot="missing-covers"
    >
      {absences.map((absence, index) => (
        <CoverShelf key={absence.absenceId}>
          <AwayCover absence={absence} isFirst={index === 0} {...place} />
        </CoverShelf>
      ))}
    </div>
  );
}
