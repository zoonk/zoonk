/** What's said from one second of a video to another. */
export type Said = { end: number; start: number; words: string };

const TIMES =
  /^(?:(?<startHours>\d+):)?(?<startMinutes>\d+):(?<startSeconds>\d+(?:\.\d+)?)\s+-->\s+(?:(?<endHours>\d+):)?(?<endMinutes>\d+):(?<endSeconds>\d+(?:\.\d+)?)/u;

const IN_HOUR = 3600;
const IN_MINUTE = 60;
const TAG = /<[^<>]{0,200}>/gu;
const SENTENCE_END = /[.!?…。！？]["”’)]?$/u;
/** A screen changes more than once in what takes longer to say. */
const LONGEST = 4;

const toSeconds = (hours = "0", minutes = "0", seconds = "0") =>
  Number(hours) * IN_HOUR + Number(minutes) * IN_MINUTE + Number(seconds);

/** A cue that runs over two files of a stream is in both. */
function readCues(text: string): Said[] {
  const cues = new Map<string, Said>();
  let open: Said | null = null;

  for (const line of text.split(/\r?\n/u)) {
    const times = TIMES.exec(line)?.groups;

    if (times) {
      open = {
        end: toSeconds(times.endHours, times.endMinutes, times.endSeconds),
        start: toSeconds(times.startHours, times.startMinutes, times.startSeconds),
        words: "",
      };
    } else if (!line.trim()) {
      open = null;
    } else if (open) {
      open.words = `${open.words} ${line.replaceAll(TAG, "")}`.replaceAll(/\s+/gu, " ").trim();
      cues.set(String(open.start), open);
    }
  }

  return [...cues.values()].toSorted((one, other) => one.start - other.start);
}

/** In parts of a few seconds, each as far into it as its words are. */
function splitCue({ end, start, words }: Said): Said[] {
  const count = Math.max(1, Math.ceil((end - start) / LONGEST));
  const takes = (end - start) / count;
  const said = words.split(" ");

  return Array.from({ length: count }, (_, index) => ({
    end: start + (index + 1) * takes,
    start: start + index * takes,
    words: said
      .slice(
        Math.round((index * said.length) / count),
        Math.round(((index + 1) * said.length) / count),
      )
      .join(" "),
  }));
}

/** What someone says in a video, from its captions (WebVTT), a few seconds at a time. */
export const readCaptions = (text: string): Said[] =>
  readCues(text).flatMap((cue) => splitCue(cue));

/** Nobody wants to hear half a sentence, and captions a machine wrote can end none. */
const MOST_ADDED = 2;

/** A moment of a video with the sentences it starts and ends in, so it can be played by itself. */
export function toWholeSentences(
  { end, start }: Pick<Said, "end" | "start">,
  said: readonly Said[],
): { end: number; start: number } {
  const first = said.findIndex((part) => part.start >= start);
  const last = said.findLastIndex((part) => part.end <= end);

  const before = said
    .slice(Math.max(0, first - MOST_ADDED), Math.max(0, first))
    .findLastIndex(({ words }) => SENTENCE_END.test(words));

  const after = said
    .slice(last, last + 1 + MOST_ADDED)
    .findIndex(({ words }) => SENTENCE_END.test(words));

  const from = Math.max(0, first - MOST_ADDED) + before + 1;

  return {
    end: said[last + Math.max(0, after)]?.end ?? end,
    start: (before === -1 && first > MOST_ADDED ? said[first] : said[from])?.start ?? start,
  };
}
