import { LessonRichLine } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { type Line } from "./layout";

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
