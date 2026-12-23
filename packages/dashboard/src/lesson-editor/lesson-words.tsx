import { LessonRichLine } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import {
  CornerIcon,
  MarkedText,
  hasExampleFrame,
} from "@zoonk/player/lesson/_components/marked-text";
import { type Line } from "./layout";
import { type LineMarks } from "./line-marks";

/** A line as learners read it. Its blank lines keep their height, so opening it moves nothing. */
export function LessonWords({
  as,
  language,
  text,
}: {
  as: Line["role"];
  language: string;
  text: string;
}) {
  return as === "text" || as === "note" ? (
    <RichTextBlocks className="gap-7" locale={language} text={text} />
  ) : (
    <LessonRichLine literalNumbers text={text} />
  );
}

/** A screen's main text with its frame, underline and icon, as the lesson draws them. */
export function MarkedWords({
  language,
  marks: { example, icon, underline },
  text,
}: {
  language: string;
  marks: Pick<LineMarks, "example" | "icon" | "underline">;
  text: string;
}) {
  if (!example && !icon && !underline) {
    return <LessonWords as="text" language={language} text={text} />;
  }

  const marks = { example, icon, ideaIndex: null, underline };

  return (
    <div className="flow-root">
      {icon && !hasExampleFrame({ marks, text }) && <CornerIcon icon={icon} />}
      <MarkedText locale={language} marks={marks} text={text} />
    </div>
  );
}
