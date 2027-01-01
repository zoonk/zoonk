"use client";

import { type LessonDraft, type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { findPlace } from "./edit-screen";
import { LineField, type LineProps } from "./line-field";
import { UsePicture } from "./use-picture";
import { type Tell } from "./use-problems";
import { useLineWords } from "./use-screen-words";

/** What our AI said where the company's pages show nothing, until someone has a picture of it. */
export function WordsScreen({
  draft,
  line,
  onChange,
  onFiles,
  screen,
  tell,
}: {
  draft: LessonDraft;
  line: LineProps;
  onChange: (change: { text: string }) => void;
  onFiles: (files: File[]) => void;
  screen: ScreenOf<"words">;
  tell: Tell;
}) {
  const words = useLineWords({ kind: draft.kind, place: findPlace(draft, screen.id) });

  return (
    <div className="max-w-column flex w-full flex-col items-start gap-4">
      <div className="w-full">
        <LineField
          {...line}
          {...words}
          language={draft.language}
          onChange={(text) => onChange({ text })}
          problem={tell("text")}
          value={screen.text}
        />
      </div>
      <UsePicture onFiles={onFiles} />
    </div>
  );
}
