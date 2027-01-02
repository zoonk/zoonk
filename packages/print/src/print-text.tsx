import { renderMathMarkup } from "@zoonk/learn/rich-text/math-markup";
import { type RichInlineSegment } from "@zoonk/learn/rich-text/rich-inline-segments";
import { parseRichInline } from "@zoonk/learn/rich-text/rich-text-parser";

/** A formula's LaTeX in words, in the document's language (`speakMath` in `@zoonk/learn`). */
export type SpeakMath = (latex: string) => string;

/** A PDF's tags flatten MathML, which would read a half as "12", so a formula is one picture with its words. */
function PrintedMath({
  isDisplay = false,
  latex,
  speakMath,
}: {
  isDisplay?: boolean;
  latex: string;
  speakMath: SpeakMath;
}) {
  return (
    <span
      aria-label={speakMath(latex)}
      // oxlint-disable-next-line react/no-danger -- KaTeX returns escaped MathML with trust disabled.
      dangerouslySetInnerHTML={{
        __html: renderMathMarkup({ displayMode: isDisplay, text: latex }),
      }}
      data-slot={isDisplay ? "print-display-math" : "print-math"}
      role="img"
    />
  );
}

/** The space in "R$ 12,50", where a line must not end. */
const SPACE_IN_PRICE = /(?<=\p{Sc})\s(?=\d)/gu;

function PrintedSegment({
  segment,
  speakMath,
}: {
  segment: RichInlineSegment;
  speakMath: SpeakMath;
}) {
  switch (segment.kind) {
    case "bold":
      return <strong>{segment.text}</strong>;
    case "italic":
      return <em>{segment.text}</em>;
    case "code":
      return <code>{segment.text}</code>;
    case "math":
      return <PrintedMath latex={segment.text} speakMath={speakMath} />;
    case "displayMath":
      return <PrintedMath isDisplay latex={segment.text} speakMath={speakMath} />;
    case "text":
      return segment.text.replaceAll(SPACE_IN_PRICE, "\u00A0");
    default:
      throw new Error("Unknown rich text segment.");
  }
}

/** Lesson text: emphasis, code and `$...$` math. */
export function PrintText({ speakMath, text }: { speakMath: SpeakMath; text: string }) {
  return parseRichInline(text).map((segment, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- Paper never reorders.
    <PrintedSegment key={index} segment={segment} speakMath={speakMath} />
  ));
}
