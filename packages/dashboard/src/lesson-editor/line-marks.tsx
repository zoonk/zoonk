"use client";

import { toFramed, toUnderlined } from "@zoonk/core/brands/courses/screen-highlight";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { Button } from "@zoonk/ui/components/button";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { SquareDashedIcon, UnderlineIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The sentence a screen frames as its example and the words it underlines. */
export type LineMarks = {
  example: string | null;
  icon: LessonIcon | null;
  onChange: (marks: { example?: string | null; underline?: string | null }) => void;
  underline: string | null;
};

const MARK_CLASS = "aria-pressed:bg-muted";

/** Frames or underlines what's selected, or the sentence they're in, and shows it as people see it. */
export function MarkActions({
  marks: { example, onChange, underline },
  onClose,
  picked,
  text,
}: {
  marks: LineMarks;
  onClose: () => void;
  picked: string;
  text: string;
}) {
  const t = useExtracted();
  const isFramed = example !== null && picked !== "" && withoutBold(example).includes(picked);
  const isUnderlined = underline !== null && picked !== "" && underline.includes(picked);
  const framed = isFramed ? null : toFramed(picked, text);
  const underlined = isUnderlined ? null : toUnderlined(picked, text);

  const mark = (change: Parameters<typeof onChange>[0]) => () => {
    onChange(change);
    onClose();
  };

  return (
    <>
      <Button
        aria-label={t({
          description: "Puts a frame with the word Example around the selected sentence.",
          message: "Frame it as an example",
        })}
        aria-pressed={isFramed}
        className={MARK_CLASS}
        disabled={!isFramed && framed === null}
        focusableWhenDisabled
        onClick={mark({ example: framed })}
        onMouseDown={(event) => event.preventDefault()}
        size="icon-lg"
        variant="outline"
      >
        <SquareDashedIcon aria-hidden="true" />
      </Button>
      <Button
        aria-label={t({ description: "Underlines the selected words.", message: "Underline" })}
        aria-pressed={isUnderlined}
        className={MARK_CLASS}
        disabled={!isUnderlined && underlined === null}
        focusableWhenDisabled
        onClick={mark({ underline: underlined })}
        onMouseDown={(event) => event.preventDefault()}
        size="icon-lg"
        variant="outline"
      >
        <UnderlineIcon aria-hidden="true" />
      </Button>
    </>
  );
}
