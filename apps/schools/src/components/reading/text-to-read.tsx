import { listTextWords } from "@zoonk/core/schools/reading/follow-reading";
import { cn } from "@zoonk/ui/lib/utils";

type Piece = { index: number; text: string };

/** Each paragraph as its words, every one with what stands around it and its number in the text. */
function toParagraphs(text: string): Piece[][] {
  let counted = 0;

  return text.split(/\n{2,}/u).map((paragraph) => {
    const words = listTextWords(paragraph);

    return words.map(({ start }, position) => {
      const from = position === 0 ? 0 : start;
      const to = words[position + 1]?.start ?? paragraph.length;
      const index = counted;
      counted += 1;
      return { index, text: paragraph.slice(from, to) };
    });
  });
}

/**
 * A text in letters big enough to follow with a finger. While someone reads, what's behind them goes quiet, so
 * the first dark word is where they are. Nothing marks a word as wrong: that's for afterward.
 */
export function TextToRead({ at, text }: { at: number | null; text: string }) {
  return (
    <div className="flex flex-col gap-6 text-2xl leading-[1.7] font-medium sm:text-3xl sm:leading-[1.7]">
      {toParagraphs(text).map((words) => (
        <p className="text-pretty" key={words[0]?.index}>
          {words.map(({ index, text: word }) => (
            <span
              className={cn(
                "transition-colors duration-300 motion-reduce:transition-none",
                at !== null && index < at && "text-muted-foreground",
              )}
              data-word={index}
              key={index}
            >
              {word}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
