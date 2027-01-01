import { useLawPlaceName } from "@/components/laws/law-words";
import { getLawsPath, getRequirementPath } from "@/lib/required-paths";
import { type listRequired } from "@zoonk/core/teams/required/list-required";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { CoverSkeleton } from "@zoonk/learn/_components/cover-skeleton";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { cn } from "@zoonk/ui/lib/utils";
import { PresentationIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useNoCourseLabel } from "./no-course";
import { RequiredDay } from "./required-day";

type Seen = z.output<typeof listRequired.output>;
export type RequiredTraining = Seen["trainings"][number];
type Training = RequiredTraining;

/** Under a cover: a person teaches it. */
export function InPerson() {
  const noCourse = useNoCourseLabel();

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <PresentationIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="truncate">{noCourse("inPerson")}</span>
    </span>
  );
}

function CoverState({
  training: { all, done, isGiven, isWaiting, taught, unwritten },
}: {
  training: Training;
}) {
  const t = useExtracted();
  const noCourse = useNoCourseLabel();

  if (isWaiting) {
    return (
      <span className="text-warning-text font-medium">
        {t({
          description:
            "Under a law's course that can't be given yet, since the company has to say something first, such as its policy.",
          message: "Needs your rules",
        })}
      </span>
    );
  }

  if (unwritten) {
    return unwritten === "writing" ? (
      t({
        description: "Under a course that was given and is still being written.",
        message: "Being written",
      })
    ) : (
      <span className="text-warning-text font-medium">{t("Couldn’t be written")}</span>
    );
  }

  if (isGiven && all > 0) {
    return <PeopleMeter done={done} total={all} />;
  }

  return taught === "inPerson" ? (
    <InPerson />
  ) : (
    (noCourse(taught) ??
      t({
        description: "Under a course the company set up and gave to nobody.",
        message: "Not given yet",
      }))
  );
}

/** Where it stands, and the nearest day it's for. The day goes under words with no room beside them; a bar shrinks instead. */
export function TrainingState({ today, training }: { today: string; training: Training }) {
  return (
    <span
      className={cn(
        "flex min-w-0 grow items-center justify-between gap-x-3",
        training.taught === "inPerson" && "flex-wrap",
      )}
    >
      <CoverState training={training} />
      {training.nextOn && !training.isWaiting && (
        <RequiredDay day={training.nextOn} today={today} />
      )}
    </span>
  );
}

/** What needs the company first, then the nearest day. */
function byWhatIsNext(a: Training, b: Training): number {
  return (
    Number(b.isWaiting) - Number(a.isWaiting) ||
    (a.nextOn ?? "9").localeCompare(b.nextOn ?? "9") ||
    a.title.localeCompare(b.title)
  );
}

export function RequiredCovers({
  color,
  company,
  today,
  trainings,
}: { color: string | null; company: string } & Pick<Seen, "today" | "trainings">) {
  return (
    <CourseShelf>
      {trainings.toSorted(byWhatIsNext).map((training) => (
        <CourseCover
          ground={training.cardId ? "neutral" : { company: color }}
          key={training.id}
          open={{ href: getRequirementPath(company, training.id) }}
          picture={training.picture}
          title={training.title}
        >
          <TrainingState today={today} training={training} />
        </CourseCover>
      ))}
    </CourseShelf>
  );
}

export function RequiredStart({
  company,
  place: { country, region },
}: {
  company: string;
  place: { country: string; region: string | null };
}) {
  const t = useExtracted();
  const nameOf = useLawPlaceName();

  return (
    <CoverShelf>
      <CoverFrame
        subject={{ ground: "neutral", kind: "sticker", picture: getSticker("law book") }}
        title={t({
          description:
            "On an empty page of required training. {place} is a country or a state, such as Brazil or New York.",
          message: "What the law asks in {place}",
          values: { place: nameOf({ country, ...(region && { region }) }) },
        })}
      >
        <EnterLink href={getLawsPath(company)}>
          {t({
            description: "A button. Opens the list of the laws on training where a company is.",
            message: "See what applies",
          })}
        </EnterLink>
      </CoverFrame>
    </CoverShelf>
  );
}

export function RequiredSkeleton() {
  return (
    <CoverShelf>
      <CoverSkeleton />
    </CoverShelf>
  );
}
