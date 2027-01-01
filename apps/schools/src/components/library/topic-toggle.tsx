"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { cn } from "@zoonk/ui/lib/utils";

const PICTURE_SIZE = 80;

/** A lesson that could be made, as a card to pick. */
export function TopicToggle({
  isOn,
  mark,
  onChange,
  picture,
  title,
}: {
  isOn: boolean;
  /** Beside its box, such as a padlock. */
  mark?: React.ReactNode;
  onChange: (isOn: boolean) => void;
  picture: LessonIcon;
  title: string;
}) {
  return (
    <li>
      <label
        className={cn(
          "bg-muted/60 hover:bg-muted relative flex h-full min-h-40 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl px-3 pt-8 pb-4 text-center lg:min-h-48",
          isOn && "ring-foreground ring-2 ring-inset",
        )}
      >
        <span className="absolute inset-e-3 top-3 flex items-center gap-2">
          {mark}
          <Checkbox checked={isOn} onCheckedChange={onChange} />
        </span>
        <LessonPicture
          className="text-muted-foreground size-16 lg:size-20"
          drawn
          picture={picture}
          size={PICTURE_SIZE}
        />
        <span className="long-words text-sm font-medium wrap-anywhere lg:text-base">{title}</span>
      </label>
    </li>
  );
}
