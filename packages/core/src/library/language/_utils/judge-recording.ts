import "server-only";
import {
  type AssessPronunciationSchema,
  assessPronunciation,
} from "@zoonk/ai/tasks/language/assess-pronunciation";
import { toError } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type SpokenAnswerMatch } from "../spoken-answer-match";
import { firstMatching } from "./first-matching";
import { type SpokenAudio } from "./spoken-audio";

export type HeardSentence = {
  match: SpokenAnswerMatch;
  transcript: string;
  /** How the transcript sounds, for a line shown with its sound. */
  transcriptRomanization?: string | null;
};

export type HearInput = {
  audio: SpokenAudio;
  expected: string;
  /**
   * Set for a line said without seeing it: the other lines that are as right, and whether anything
   * else says what it means. A line in view is only right as written.
   */
  fromMemory?: {
    otherLines: readonly string[];
    saysTheMeaning: (heard: string) => Promise<boolean>;
  };
  language: string;
  learnerLanguage?: string;
  romanization?: string | null;
  userId: string;
};

/** Its answers vary by seconds and one alone can mishear, so two listen at once. */
const JUDGE_LISTENS = 2;

type Listen = { data: AssessPronunciationSchema | null };

type JudgeInput = HearInput & {
  /** Whether the words were said at all, not how they came out. */
  asksIfSaid?: boolean;
  transcriberHeard?: string;
};

async function listenOnce(input: JudgeInput): Promise<Listen> {
  try {
    const { data } = await assessPronunciation({
      analytics: { contentScope: "personal", distinctId: input.userId },
      asksIfSaid: input.asksIfSaid,
      audio: input.audio.bytes,
      expectedText: input.expected,
      language: input.language,
      learnerLanguage: input.learnerLanguage,
      mediaType: input.audio.mediaType,
      romanization: input.romanization,
      transcriberHeard: input.transcriberHeard,
    });

    return { data };
  } catch (error) {
    logWarning("A pronunciation listen failed", toError(error).name);
    return { data: null };
  }
}

/** Two listens to one recording, started when it's made. */
export class RecordingJudge {
  readonly done: Promise<unknown>;
  private readonly answered: Listen[] = [];
  private readonly listens: Promise<Listen>[];

  constructor(input: JudgeInput) {
    this.listens = Array.from({ length: JUDGE_LISTENS }, async () => {
      const listen = await listenOnce(input);
      this.answered.push(listen);
      return listen;
    });

    this.done = Promise.all(this.listens);
  }

  /**
   * The first listen that `clears` the recording, or, with none by the time it's `up`, one that
   * doesn't. Null when none answered in time, and an error when every one failed.
   */
  async decide({
    clears,
    up,
  }: {
    clears: (listen: AssessPronunciationSchema) => boolean;
    up: Promise<void>;
  }): Promise<AssessPronunciationSchema | null> {
    const cleared = firstMatching(this.listens, ({ data }) => data !== null && clears(data));

    const decided = await Promise.race([cleared, up]);
    const heard = decided ? decided.data : this.answered.find(({ data }) => data)?.data;

    if (!heard && this.answered.length === JUDGE_LISTENS) {
      throw new Error("No pronunciation listen could hear the recording");
    }

    return heard ?? null;
  }
}
