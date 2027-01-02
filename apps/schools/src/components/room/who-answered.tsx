"use client";

import { type RoomStudent } from "@/lib/room/room-run";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/**
 * The class's faces, faded until each answers. There's no check, which would read as right. A tap answers for whoever
 * has no card.
 */
export function WhoAnswered({
  answeredIds,
  onPick,
  students,
}: {
  answeredIds: ReadonlySet<string>;
  onPick: (enrollmentId: string) => void;
  students: readonly RoomStudent[];
}) {
  const t = useExtracted();

  return (
    <ul
      aria-label={t("Who has answered")}
      className="grid grid-cols-7 gap-x-1 gap-y-2 overflow-y-auto"
      data-slot="who-answered"
    >
      {students.map(({ enrollmentId, name, personId }) => {
        const hasAnswered = answeredIds.has(enrollmentId);

        return (
          <li key={enrollmentId}>
            <button
              aria-label={
                hasAnswered
                  ? t({
                      description: "A student has answered. {name} is the student.",
                      message: "{name}, answered",
                      values: { name: name.full },
                    })
                  : name.full
              }
              className="focus-visible:ring-ring/50 press flex min-h-11 w-full min-w-0 flex-col items-center gap-0.5 rounded-lg outline-none focus-visible:ring-[3px]"
              onClick={() => onPick(enrollmentId)}
              type="button"
            >
              <span
                className={cn(
                  "transition-opacity motion-reduce:transition-none",
                  !hasAnswered && "opacity-30",
                )}
              >
                <PersonFace person={{ id: personId, name: name.full }} size={36} />
              </span>
              <span
                className={cn(
                  "text-2xs w-full truncate",
                  hasAnswered ? "font-medium" : "text-muted-foreground",
                )}
              >
                {name.short}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
