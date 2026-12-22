import { type EditableText } from "@zoonk/core/brands/courses/get-brand-lesson";
import { LessonRichLine } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";

/** A line as learners read it. Its blank lines keep their height, so opening it moves nothing. */
export function LessonWords({
  language,
  role,
  text,
}: {
  language: string;
  role: EditableText["role"];
  text: string;
}) {
  return role === "text" ? (
    <RichTextBlocks className="gap-7" locale={language} text={text} />
  ) : (
    <LessonRichLine literalNumbers text={text} />
  );
}
