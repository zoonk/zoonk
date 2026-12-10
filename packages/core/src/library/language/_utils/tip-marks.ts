import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { normalizePunctuation } from "@zoonk/utils/string";

/**
 * Lowercasing can change a text's length ("İ"), so the case-blind match compares the sentence's own
 * slices instead of offsets into a lowercased copy.
 */
function findWrittenMark({
  language,
  mark,
  sentence,
}: {
  language: string;
  mark: string;
  sentence: string;
}): string | null {
  if (sentence.includes(mark)) {
    return mark;
  }

  const target = mark.toLocaleLowerCase(language);

  for (let start = 0; start < sentence.length; start += 1) {
    for (let end = start + 1; end <= sentence.length; end += 1) {
      const lowered = sentence.slice(start, end).toLocaleLowerCase(language);

      if (lowered === target) {
        return sentence.slice(start, end);
      }

      if (lowered.length > target.length) {
        break;
      }
    }
  }

  return null;
}

/**
 * A mark is the part of its sentence the app underlines, so one that is the whole sentence
 * underlines nothing useful and goes, as one that isn't in it does.
 */
export function cleanMarks({
  language,
  marks,
  sentence,
}: {
  language: string;
  marks: readonly string[];
  sentence: string;
}) {
  const found = marks.flatMap((mark) => {
    const cleaned = normalizePunctuation(mark).trim();
    const written = cleaned ? findWrittenMark({ language, mark: cleaned, sentence }) : null;

    return written && normalizeDistractorKey(written) !== normalizeDistractorKey(sentence)
      ? [written]
      : [];
  });

  return [...new Set(found)];
}
