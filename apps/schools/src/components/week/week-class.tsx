"use client";

import { getNewPlanPath, getPlanPath } from "@/lib/library-paths";
import { getClassPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { MoveIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { canMove, hasTopic } from "./week-parts";

function getHref({ shown, track }: { shown: WeekClass; track: Week["tracks"][number] }): string {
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
    : getClassPath(track.classId);
}

function ClassWords({
  name,
  shown: { planned, title },
  subjectName,
  when,
}: {
  /** Its class and subject, where they have several. */
  name: string;
  shown: WeekClass;
  subjectName: string;
  when: string | undefined;
}) {
  const t = useExtracted();

  const isDone =
    planned?.state === "taught" || (planned?.state === "planned" && planned.review === "approved");

  return (
    <>
      <span className="text-muted-foreground flex shrink-0 items-start gap-1.5 text-xs empty:hidden">
        {when && <span className="sr-only">{when}</span>}
        {name}
        {isDone && <DoneMark />}
      </span>
      <span
        className={cn(
          "line-clamp-4 shrink-0 text-sm leading-5 text-balance wrap-anywhere",
          title ? "font-medium" : "text-muted-foreground",
          planned?.state === "skipped" && "line-through",
        )}
      >
        {title ? <ItemLine text={title} /> : subjectName}
      </span>
      {!planned && title && (
        <span className="sr-only">
          {t({
            description: "What a class would do next, that nobody planned yet.",
            message: "Suggested",
          })}
        </span>
      )}
    </>
  );
}

/** One class of the week. Dashed until somebody keeps it. */
export function WeekClassCard({
  isTarget,
  name,
  onDrag,
  onDrop,
  onMove,
  shown,
  subjectName,
  track,
  when,
}: {
  /** While something is dragged, whether it could land here. */
  isTarget: boolean;
  /** Empty for whoever has one class and one subject. */
  name: string;
  onDrag: (isOn: boolean) => void;
  onDrop: () => void;
  onMove: () => void;
  shown: WeekClass;
  subjectName: string;
  track: Week["tracks"][number];
  when?: string;
}) {
  const t = useExtracted();
  const { planned, time, title } = shown;
  const isKept = planned !== null;
  const isMovable = canMove(shown);

  return (
    // Dragging is a shortcut: the button on each card moves it from a keyboard, a phone or a screen reader.
    <div
      className={cn(
        "group/class relative flex min-h-24 shrink-0 grow flex-col rounded-xl",
        isKept ? "bg-muted/60" : "border-input border border-dashed",
        !isKept && !hasTopic(shown) && "border-border/50",
        time.isOver && planned?.state !== "taught" && "opacity-60",
        isTarget && "ring-ring ring-2 ring-inset",
      )}
      data-kept={isKept || undefined}
      data-subject={getSchoolSubject(track.subjectKey)}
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
        event.dataTransfer.setData("text/plain", title ?? "");
        onDrag(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop();
      }}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-3 inset-s-1.5 w-[3px] rounded-full",
          isKept ? "bg-subject" : "bg-subject/40",
        )}
      />
      <LearnLink
        className={cn(
          "focus-visible:ring-ring/50 flex flex-1 flex-col gap-1 rounded-xl p-3 ps-4 outline-none focus-visible:ring-[3px]",
          isMovable && "pe-10",
        )}
        href={getHref({ shown, track })}
      >
        <ClassWords name={name} shown={shown} subjectName={subjectName} when={when} />
      </LearnLink>
      {isMovable && (
        <Button
          aria-label={t({
            description: "[button] Moves a class to another time. {title} is its topic.",
            message: "Move {title}",
            values: { title: title ?? track.className },
          })}
          className="absolute inset-e-0.5 top-0.5 lg:opacity-0 lg:group-focus-within/class:opacity-100 lg:group-hover/class:opacity-100"
          onClick={onMove}
          size="icon-sm"
          variant="ghost"
        >
          <MoveIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
