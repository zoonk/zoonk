"use client";

import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { Spinner } from "@zoonk/ui/components/spinner";
import { getKindPicture } from "../look/kind-stickers";

const PICTURE = 80;

/** For what was written on paper: a photo of the page. */
export function PagePhoto({
  isBusy,
  label,
  onPick,
}: {
  isBusy: boolean;
  label: string;
  onPick: (files: File[]) => void;
}) {
  return (
    <label className="bg-muted/60 hover:bg-muted has-focus-visible:ring-ring/50 press flex h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl text-center font-medium has-focus-visible:ring-[3px]">
      <span className="grid size-20 place-items-center">
        {isBusy ? (
          <Spinner aria-hidden="true" className="text-muted-foreground size-7" />
        ) : (
          <LessonPicture className="size-full" picture={getKindPicture("file")} size={PICTURE} />
        )}
      </span>
      {label}
      <input
        accept="image/*"
        className="sr-only"
        disabled={isBusy}
        multiple
        onChange={({ target }) => {
          onPick([...(target.files ?? [])]);
          target.value = "";
        }}
        type="file"
      />
    </label>
  );
}
