import "server-only";
import { waitUntil } from "@vercel/functions";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type SpokenWordResult } from "../spoken-answer-match";
import { loadPracticeWords } from "./practice-words";
import { getSpokenAnswerExplanation } from "./spoken-answer-explanation";

type TipsInput = Pick<Parameters<typeof getSpokenAnswerExplanation>[0], "cache" | "userId"> & {
  step: Parameters<typeof getSpokenAnswerExplanation>[0]["step"] & {
    lessonId?: string;
    romanization?: string | null;
  };
};

/** One more than a verdict explains, since the judge can clear one of them. */
const MAX_STARTED = 3;

function tipKey({ heard, text }: SpokenWordResult): string {
  return JSON.stringify([text, heard]);
}

/**
 * How to say each word that came out close to the line's, written while the recording is judged. A
 * verdict shows the ones about what it says we heard, and never waits for one still being written.
 */
export class SpokenTips {
  private readonly tips = new Map<string, Promise<string | null>>();
  private readonly input: TipsInput;

  constructor(input: TipsInput) {
    this.input = input;
  }

  /** Each started tip is paid for, so it finishes and is saved for the next learner. */
  start(words: readonly SpokenWordResult[]) {
    for (const word of words.slice(0, MAX_STARTED)) {
      const tip = this.write(word);
      this.tips.set(tipKey(word), tip);
      waitUntil(tip);
    }
  }

  async readWritten(words: readonly SpokenWordResult[]): Promise<string | null> {
    const written = await Promise.all(
      words.map((word) => Promise.race([this.tips.get(tipKey(word)), Promise.resolve(null)])),
    );

    return written.filter(Boolean).join(" ") || null;
  }

  private async write(word: SpokenWordResult): Promise<string | null> {
    const { step } = this.input;

    const { data, error } = await safeAsync(async () => {
      const words = await loadPracticeWords({
        learnerLanguage: step.learnerLanguage,
        lessonId: step.lessonId,
        line: { line: step.targetText, romanization: step.romanization ?? null },
        targetLanguage: step.targetLanguage,
        words: [word],
      });

      return getSpokenAnswerExplanation({ ...this.input, words });
    });

    if (error) {
      reportFailure("Spoken answer tip failed", { error: withoutPayload(error) });
      return null;
    }

    return data;
  }
}
