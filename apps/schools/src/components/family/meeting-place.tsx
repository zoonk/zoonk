"use client";

import { type seeMeetingTimes } from "@zoonk/core/schools/meetings/book-meeting";
import { cn } from "@zoonk/ui/lib/utils";
import { MapPinIcon, PhoneIcon, VideoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Time = z.output<typeof seeMeetingTimes.output>["times"][number];

const WAY_ICONS = { inPerson: MapPinIcon, phone: PhoneIcon, video: VideoIcon } as const;

export function useMeetingWays(): Record<Time["how"], string> {
  const t = useExtracted();

  return {
    inPerson: t({ description: "How a meeting happens.", message: "At school" }),
    phone: t({ description: "How a meeting happens.", message: "By phone" }),
    video: t({ description: "How a meeting happens.", message: "By video" }),
  };
}

/** "At school, Room 12": whether to drive there, before anybody picks an hour. */
export function MeetingPlace({
  className,
  how,
  place,
}: Pick<Time, "how" | "place"> & { className?: string }) {
  const ways = useMeetingWays();
  const Icon = WAY_ICONS[how];

  return (
    <span className={cn("flex items-center gap-2 text-base wrap-anywhere", className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {how === "video" && place ? (
        <a className="soft-link" href={place} rel="noreferrer" target="_blank">
          {ways[how]}
        </a>
      ) : (
        [ways[how], place].filter(Boolean).join(", ")
      )}
    </span>
  );
}
