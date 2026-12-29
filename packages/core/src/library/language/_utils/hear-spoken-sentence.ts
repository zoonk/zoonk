import "server-only";
import { waitUntil } from "@vercel/functions";
import { safeAsync } from "@zoonk/utils/error";
import { toLineKey } from "../../../language/words/find-words";
import {
  type SpokenAnswerMatch,
  type SpokenWordResult,
  matchSpokenAnswer,
  withWords,
} from "../spoken-answer-match";
import { type HearInput, type HeardSentence, RecordingJudge } from "./judge-recording";
import { type Listener, listenToRecording } from "./listen-to-recording";
import { type AgreedWord, agreeOnWords } from "./listeners-agree";
import { SoundOfSpeech } from "./sound-of-speech";
import { type TakeClips } from "./take-clips";
import { allSaid, needsSurnameCheck } from "./transcript-reading";
import { withNothingSaid } from "./unsaid-line";

/**
 * How long a learner waits for the listeners and the judge before the doubt goes to them. With the
 * recording's upload and the answer's save around it, the screen answers within 5 seconds.
 */
const HEAR_WITHIN_MS = 4300;

/** Gets the words that came out so close to the line's that the recording is judged for them. */
type OnDoubt = (words: readonly SpokenWordResult[]) => void;

function noSpeech({ expected, language }: HearInput): HeardSentence {
  return { match: matchSpokenAnswer({ expected, heard: "", language }), transcript: "" };
}

/** The line's words with what was agreed about each, which may be by its romanized words. */
function toLineMatch({
  agreed,
  input: { expected, language },
  transcript,
}: {
  agreed: readonly SpokenWordResult[];
  input: HearInput;
  transcript: string;
}): SpokenAnswerMatch {
  const spelled = matchSpokenAnswer({ expected, heard: transcript, language });
  const verdict = withWords([...agreed], spelled.normalizedHeard);

  if (verdict.isCorrect) {
    return withWords(
      spelled.words.map((word) => toSaid(word)),
      spelled.normalizedHeard,
    );
  }

  return spelled.words.length === agreed.length
    ? {
        ...verdict,
        words: verdict.words.map((word, index) => ({
          ...word,
          text: spelled.words[index]?.text ?? word.text,
        })),
      }
    : { ...spelled, isCorrect: false, score: verdict.score };
}

function countFlagged({ match }: Listener): number {
  return match?.words.filter((word) => word.status !== "correct").length ?? 0;
}

/** What the learner sees we heard: the listener that heard the most of the line. */
function pickTranscript(listeners: readonly Listener[]): string {
  return (
    listeners.toSorted((one, other) => countFlagged(one) - countFlagged(other))[0]?.transcript ?? ""
  );
}

function isMatched(listener: Listener): listener is Listener & { match: SpokenAnswerMatch } {
  return listener.match !== null;
}

/**
 * From memory, two listeners who weren't told the line writing the same words, which don't say what
 * it means, leave no doubt that something else was said.
 */
function agreeOnOtherWords({
  language,
  listeners,
}: {
  language: string;
  listeners: readonly Listener[];
}): boolean {
  const others = listeners
    .filter((listener) => listener.saysMeaning === false)
    .map(({ transcript }) => toLineKey({ language, text: transcript }));

  return new Set(others).size < others.length;
}

/** The words still flagged once the judge has heard the ones in doubt, each by itself where it can. */
function withJudgment({
  agreed,
  judged,
}: {
  agreed: readonly AgreedWord[];
  judged: readonly SpokenWordResult[];
}): SpokenWordResult[] {
  const isSaid = (index: number) =>
    judged.length === agreed.length
      ? judged[index]?.status === "correct"
      : judged.every((word) => word.status === "correct");

  return agreed.map((word, index) => (word.near && isSaid(index) ? toSaid(word) : toResult(word)));
}

/** A word they agree wasn't said, or was another one, so nobody has to listen again. */
function isSettledMiss(word: AgreedWord): boolean {
  return word.status !== "correct" && !word.near;
}

/** One listener alone can drop or rewrite words that were said. */
function onlyFromOne(word: AgreedWord): AgreedWord {
  return word.status === "correct" ? word : { ...word, near: true };
}

function toResult({ heard, status, text }: SpokenWordResult): SpokenWordResult {
  return { heard, status, text };
}

function toSaid({ text }: { text: string }): SpokenWordResult {
  return { heard: null, status: "correct", text };
}

function locateClips({
  clips,
  heard: { match },
  input: { language },
  listeners,
}: {
  clips?: TakeClips;
  heard: HeardSentence;
  input: HearInput;
  listeners: readonly Listener[];
}) {
  const recognizer = listeners.find(({ timings }) => timings);

  if (recognizer?.timings && recognizer.match && !match.isCorrect) {
    clips?.locate({
      language,
      recognized: recognizer.match.words,
      timings: recognizer.timings,
      transcript: recognizer.transcript,
      words: match.words,
    });
  }
}

class Hearing {
  private readonly input: HearInput;
  private judge: RecordingJudge | null = null;
  private readonly onDoubt?: OnDoubt;
  private readonly sounds: SoundOfSpeech;
  private timer: NodeJS.Timeout | undefined;
  private readonly up: Promise<void>;

  constructor({ input, onDoubt }: { input: HearInput; onDoubt?: OnDoubt }) {
    this.input = input;
    this.onDoubt = onDoubt;
    this.sounds = new SoundOfSpeech(input);

    this.up = new Promise((resolve) => {
      this.timer = setTimeout(resolve, HEAR_WITHIN_MS);
    });
  }

  private listenClosely(transcriberHeard?: string): RecordingJudge {
    if (!this.judge) {
      this.judge = new RecordingJudge({ ...this.input, transcriberHeard });
      waitUntil(this.judge.done);
    }

    return this.judge;
  }

  /**
   * Every word of the line judged from the recording, where no transcript can settle it. Nobody
   * answering in time leaves the doubt with the learner, whose answer is then right.
   */
  async judgeLine(transcript = ""): Promise<HeardSentence> {
    const { expected, language } = this.input;

    const heard = await this.listenClosely(transcript || undefined).decide({
      clears: ({ words }) => words.every((word) => word.status === "correct"),
      up: this.up,
    });

    const said = heard?.transcript || transcript || expected;
    const { normalizedHeard, words } = matchSpokenAnswer({ expected, heard: said, language });

    return {
      match: withWords(
        heard ? heard.words.map((word) => toResult(word)) : words.map((word) => toSaid(word)),
        normalizedHeard,
      ),
      transcript: said,
    };
  }

  private listen() {
    return listenToRecording({
      input: this.input,
      onDefault: (listener) => this.doubtEarly(listener),
      sounds: this.sounds,
      up: this.up,
    });
  }

  /** The judge takes seconds, so it starts on the first transcript that's only a little off. */
  private doubtEarly({ isRight, match, transcript }: Listener) {
    if (isRight || !match) {
      return;
    }

    const words = agreeOnWords({ language: this.input.language, matches: [match] });

    if (words.some((word) => word.near) && !words.some((word) => isSettledMiss(word))) {
      const line = toLineMatch({ agreed: words, input: this.input, transcript }).words;
      this.onDoubt?.(line.filter((_, index) => words[index]?.near));
      this.listenClosely(transcript);
    }
  }

  private async withSound(heard: HeardSentence): Promise<HeardSentence> {
    if (heard.match.words.every((word) => word.status === "correct")) {
      return heard;
    }

    const sound = await Promise.race([this.sounds.read(heard.transcript), this.up]);
    return { ...heard, transcriptRomanization: sound ?? null };
  }

  /** Its words stay as they were heard, since another right line leaves out some of this one's. */
  private takeAsRight({ match, transcript }: Listener): Promise<HeardSentence> {
    const { input } = this;

    const line = match
      ? toLineMatch({ agreed: match.words, input, transcript })
      : allSaid(matchSpokenAnswer({ ...input, heard: transcript }));

    return this.withSound({ match: { ...line, isCorrect: true, score: 1 }, transcript });
  }

  private async settle(listeners: readonly Listener[]): Promise<HeardSentence> {
    const { input } = this;
    const matched = listeners.filter((listener) => isMatched(listener));
    const transcript = pickTranscript(matched);
    const [only] = listeners;

    if (matched.length === 0) {
      return this.judgeLine(only?.transcript);
    }

    const compared = agreeOnWords({
      language: input.language,
      matches: matched.map(({ match }) => match),
    });

    const backed =
      matched.length > 1 || listeners.filter((item) => item.saysMeaning === false).length > 1;

    const agreed = backed ? compared : compared.map((word) => onlyFromOne(word));

    const toHeard = (words: readonly SpokenWordResult[]) => ({
      match: toLineMatch({ agreed: words, input, transcript }),
      transcript,
    });

    if (input.fromMemory && matched.length > 1 && matched.every(({ saysAnother }) => saysAnother)) {
      const { match } = toHeard(agreed);
      return { match: withNothingSaid(match), transcript };
    }

    const withoutDoubts = agreed.map((word) => (word.near ? toSaid(word) : toResult(word)));

    if (agreed.some((word) => isSettledMiss(word)) || !agreed.some((word) => word.near)) {
      return toHeard(withoutDoubts);
    }

    const judge = (judged: readonly SpokenWordResult[]) => withJudgment({ agreed, judged });

    const { data: listen, error } = await safeAsync(() =>
      this.listenClosely(transcript).decide({
        clears: ({ words: judged }) => judge(judged).every((word) => word.status === "correct"),
        up: this.up,
      }),
    );

    if (listen && !error) {
      return toHeard(judge(listen.words));
    }

    return toHeard(
      agreeOnOtherWords({ language: input.language, listeners })
        ? agreed.map((word) => toResult(word))
        : withoutDoubts,
    );
  }

  async hear(clips?: TakeClips): Promise<HeardSentence> {
    try {
      return await this.grade(clips);
    } finally {
      clearTimeout(this.timer);
    }
  }

  private async grade(clips?: TakeClips): Promise<HeardSentence> {
    const { input } = this;

    // A transcript can spell a surname right even when the speaker used its ordinary reading.
    if (await needsSurnameCheck(input)) {
      this.listenClosely();
      const { listeners, right } = await this.listen();

      if (right?.saysMeaning) {
        return this.takeAsRight(right);
      }

      return listeners.length === 0 ? noSpeech(input) : this.judgeLine();
    }

    const { defaultHeard, listeners, right } = await this.listen();

    if (right) {
      return this.takeAsRight(right);
    }

    const isOneWord = noSpeech(input).match.words.length <= 1;

    // The default transcriber hears nothing only in some one-word answers, so a longer sentence it
    // heard nothing of wasn't said in full.
    if (listeners.length === 0 || (defaultHeard === "" && !isOneWord)) {
      if (defaultHeard === null) {
        throw new Error("Nobody could listen to the recording");
      }

      return noSpeech(input);
    }

    const saidNothingOfIt = listeners.every(({ match }) => match !== null && match.score === 0);

    // One listener can write a word for a cough, so a line none of whose words were heard was said
    // only if two of them heard speech.
    if (defaultHeard && listeners.length === 1 && saidNothingOfIt) {
      return noSpeech(input);
    }

    if (defaultHeard === "") {
      return this.withSound(await this.judgeLine());
    }

    // Nobody told in time whether other words say the same, so the doubt goes to the learner.
    const [heardFirst] = listeners;

    if (
      input.fromMemory &&
      heardFirst &&
      listeners.every((item) => item.saysMeaning === undefined)
    ) {
      return this.takeAsRight(heardFirst);
    }

    const heard = await this.withSound(await this.settle(listeners));
    locateClips({ clips, heard, input, listeners });
    return heard;
  }
}

/**
 * Three listeners write down the recording at once, none of them told the line. One hearing it is
 * enough, and they back each other up, including for languages one of them refuses. Words they all
 * miss, or all write as the same other word, are settled without listening again: only a word that
 * came out close to the line's is judged from the recording itself.
 */
export function hearSpokenSentence({
  clips,
  onDoubt,
  ...input
}: HearInput & { clips?: TakeClips; onDoubt?: OnDoubt }): Promise<HeardSentence> {
  return new Hearing({ input, onDoubt }).hear(clips);
}
