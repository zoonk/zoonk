"use client";

import { getClassPlanPath, getNewPlanPath, getPlanPath } from "@/lib/school-paths";
import { getClassMark } from "@zoonk/core/schools/classes/class-mark";
import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { getSubjectPicture } from "../look/kind-stickers";
import { canMove } from "./week-parts";

const PICTURE_SIZE = 96;

type Track = Week["tracks"][number];

function getHref({ shown, track }: { shown: WeekClass; track: Track }): string {
  const [itemId] = shown.itemIds;

  if (shown.planned && shown.planned.itemIds.length > 0) {
    return getPlanPath(shown.planned.id);
  }

  return itemId && shown.planned === null
    ? getNewPlanPath({
        day: shown.time.day,
        gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
        itemId,
        slot: shown.time.slot,
        subjectId: track.classSubjectId,
      })
    : getClassPlanPath(track.classId, {
        gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
        subjectId: track.classSubjectId,
      });
}

function useClassWords({
  shown: { planned, title },
  subjectName,
  track,
  when,
}: {
  shown: WeekClass;
  subjectName: string;
  track: Track;
  when: string;
}): string {
  const t = useExtracted();

  return [
    when,
    track.className,
    title ?? subjectName,
    !planned &&
      title &&
      t({
        description: "What a class would do next, that nobody planned yet.",
        message: "Suggested",
      }),
    !title && t({ description: "A class with no topic yet.", message: "nothing planned" }),
    planned?.state === "taught" &&
      t({ description: "The class happened, and its teacher said so.", message: "taught" }),
    planned?.state === "skipped" &&
      t({ description: "There was no class at that time.", message: "no class" }),
  ]
    .filter(Boolean)
    .join(", ");
}

const CELL_CLASS =
  "focus-visible:ring-ring/50 press relative flex h-19 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg p-1 text-center outline-none focus-visible:ring-[3px] lg:h-21 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-start";

/** Its picture, whose class it is and, where there's room, what it's about. */
function CellBody({
  crest,
  isOneClass,
  label,
  languages,
  short,
  shown: { picture, planned, title },
  subject,
  track,
}: {
  crest: React.ComponentProps<typeof SchoolCrest>["school"] | null;
  isOneClass: boolean;
  label: string;
  languages: readonly string[];
  /** A class by the letters of its circle, since a phone has a narrow column for each day. */
  short: string | null;
  shown: WeekClass;
  /** What tells this hour apart from others of the same class. Null for whoever teaches it one thing. */
  subject: string | null;
  track: Track;
}) {
  const isDone = planned?.state === "taught";
  const about = title ?? (isOneClass ? null : subject);

  return (
    <span aria-hidden="true" className="contents">
      {/* With no topic yet, the subject is a line drawing wherever the class alone doesn't say which hour it is. */}
      {title || isOneClass || subject ? (
        <LessonPicture
          className="text-muted-foreground size-9 shrink-0 lg:size-11"
          drawn={!title}
          picture={picture ?? getSubjectPicture({ languages, subjectKey: track.subjectKey })}
          size={PICTURE_SIZE}
        />
      ) : (
        <span className="text-muted-foreground grid size-9 shrink-0 place-items-center lg:size-11">
          <PlusIcon className="size-5" />
        </span>
      )}
      <span className="flex max-w-full min-w-0 flex-col">
        <span
          className={cn(
            "text-xs font-semibold lg:text-sm",
            about ? "truncate" : "max-lg:truncate lg:line-clamp-2",
            isOneClass && "max-lg:hidden",
          )}
        >
          <span className={cn(short && "max-lg:hidden")}>{label}</span>
          {short && <span className="lg:hidden">{short}</span>}
        </span>
        {about && (
          <span
            className={cn(
              "text-muted-foreground line-clamp-2 text-xs leading-4 wrap-anywhere max-lg:hidden",
              planned?.state === "skipped" && "line-through",
            )}
          >
            <ItemLine text={about} />
          </span>
        )}
      </span>
      {isDone && (
        <DoneMark className="absolute inset-e-1 top-1 size-3 lg:inset-e-2 lg:top-2 lg:size-4" />
      )}
      {crest && (
        <SchoolCrest
          className="absolute inset-s-0 -top-1 size-4 lg:inset-s-1 lg:top-1"
          school={crest}
        />
      )}
    </span>
  );
}

/** One class of the week. Dashed until somebody keeps it. While classes are being moved, a press picks it. */
export function WeekClassCell({
  crest,
  isOneClass,
  isOneSubject,
  isTarget,
  label,
  languages,
  onDrag,
  onDrop,
  onMove,
  shown,
  subjectName,
  track,
  when,
}: {
  /** For whoever works at more than one school. */
  crest: React.ComponentProps<typeof SchoolCrest>["school"] | null;
  /** They have one class, so a subject is what tells its hours apart. */
  isOneClass: boolean;
  /** They teach this class one subject. */
  isOneSubject: boolean;
  /** While something is dragged, whether it could land here. */
  isTarget: boolean;
  /** Which class it is, or which subject for whoever has one class. */
  label: string;
  languages: readonly string[];
  onDrag: (isOn: boolean) => void;
  onDrop: () => void;
  /** Set while classes are being moved. */
  onMove: (() => void) | null;
  shown: WeekClass;
  subjectName: string;
  track: Track;
  /** Its day and hour in words, where only its place on the screen says them. */
  when: string;
}) {
  const words = useClassWords({ shown, subjectName, track, when });
  const isMovable = canMove(shown);

  const look = cn(
    CELL_CLASS,
    shown.planned ? "bg-muted/70 hover:bg-muted" : "border-input border border-dashed",
    isTarget && "ring-ring ring-2 ring-inset",
    onMove && !isMovable && "opacity-40",
    onMove && isMovable && "ring-foreground ring-2 ring-inset",
  );

  const inside = (
    <>
      <span className="sr-only">{words}</span>
      <CellBody
        crest={crest}
        isOneClass={isOneClass}
        label={label}
        languages={languages}
        subject={isOneSubject ? null : subjectName}
        short={isOneClass ? null : getClassMark(track.className)}
        shown={shown}
        track={track}
      />
    </>
  );

  return onMove ? (
    <button className={look} disabled={!isMovable} onClick={onMove} type="button">
      {inside}
    </button>
  ) : (
    // Dragging is a shortcut: "Move" does the same from a keyboard, a phone or a screen reader.
    <div
      data-kept={shown.planned !== null || undefined}
      data-target={isTarget || undefined}
      draggable={isMovable}
      onDragEnd={() => onDrag(false)}
      onDragOver={(event) => {
        if (isTarget) {
          event.preventDefault();
        }
      }}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", shown.title ?? "");
        onDrag(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop();
      }}
    >
      <LearnLink className={look} href={getHref({ shown, track })}>
        {inside}
      </LearnLink>
    </div>
  );
}
