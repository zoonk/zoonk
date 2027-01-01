"use client";

import { useCompany } from "@/components/app/company-context";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { CoverPicture } from "@zoonk/learn/_components/cover";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Stop = FinishedLesson["stops"][number];

const CIRCLE = "min(14rem, 30dvh)";
const TILE_PICTURE = 40;
/** So many around the one they finished, which a phone holds on one line. */
const MOST_STOPS = 4;

/** The lesson's own picture on the company's color, with a check once it's done. */
export function EndPicture({ isDone, picture }: { isDone: boolean; picture: Stop["picture"] }) {
  const color = useCompany()?.current.color;

  return (
    <span className="relative" style={{ height: CIRCLE, width: CIRCLE }}>
      <CoverPicture
        aria-hidden="true"
        className="size-full rounded-full"
        isLarge
        subject={{ ground: color ? { company: color } : "neutral", kind: "sticker", picture }}
      />
      {isDone && (
        <span
          aria-hidden="true"
          className="bg-success text-background ring-background absolute grid place-items-center rounded-full ring-4 forced-color-adjust-none"
          style={{ height: "22%", insetBlockEnd: "7%", insetInlineEnd: "7%", width: "22%" }}
        >
          <CheckIcon className="size-1/2" strokeWidth={3} />
        </span>
      )}
    </span>
  );
}

/** The ones around it, so a long course stays one line. */
function pickAround(stops: readonly Stop[], at: string): readonly Stop[] {
  const index = stops.findIndex(({ id }) => id === at);
  const from = Math.max(0, Math.min(index - 1, stops.length - MOST_STOPS));
  return stops.slice(from, from + MOST_STOPS);
}

/** The course's lessons by their pictures, in color as each is done. */
export function EndStops({ at, stops }: { at: string; stops: readonly Stop[] }) {
  const t = useExtracted();

  return (
    <ul className="flex gap-3">
      {pickAround(stops, at).map(({ id, isDone, picture, title }) => (
        <li
          className="bg-muted/70 text-muted-foreground relative grid size-18 place-items-center rounded-xl"
          key={id}
        >
          <LessonPicture drawn={!isDone} picture={picture} size={TILE_PICTURE} />
          {isDone && <DoneMark className="absolute inset-e-1.5 top-1.5" />}
          <span className="sr-only">
            {title}
            {isDone && `, ${t("Done")}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
