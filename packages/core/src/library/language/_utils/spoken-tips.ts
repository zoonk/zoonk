import "server-only";
import { waitUntil } from "@vercel/functions";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { reportFailure } from "@zoonk/utils/logger";
import { type SpokenAnswerMatch, type SpokenWordResult } from "../spoken-answer-match";
import { loadPracticeWords } from "./practice-words";
import { getSpokenAnswerExplanation } from "./spoken-answer-explanation";

type TipsInput = Pick<Parameters<typeof getSpokenAnswerExplanation>[0], "cache" | "userId"> & {
  step: Parameters<typeof getSpokenAnswerExplanation>[0]["step"] & { lessonId?: string };
};

/** One more than a verdict explains, since the judge can clear one of the words a transcript missed. */
const MAX_STARTED = 3;

/**
 * How to say each word that came out as another, written while the recording is still being judged,
 * so the verdict doesn't wait for it. A word that wasn't said has nothing to explain.
 */
export class SpokenTips {
  private readonly tips = new Map<string, Promise<string | null>>();
  private readonly input: TipsInput;

  constructor(input: TipsInput) {
    this.input = input;
  }

  /** Each started tip is paid for, so it finishes and is saved for the next learner. */
  start({ match, transcript }: { match: SpokenAnswerMatch; transcript: string }) {
    const started = match.words
      .filter((word) => word.status === "different")
      .slice(0, MAX_STARTED)
      .map((word) => this.tipFor({ transcript, word }));

    waitUntil(Promise.all(started));
  }

  async read({
    transcript,
    words,
  }: {
    transcript: string;
    words: readonly SpokenWordResult[];
  }): Promise<string | null> {
    const tips = await Promise.all(
      words
        .filter((word) => word.status === "different")
        .map((word) => this.tipFor({ transcript, word })),
    );

    return tips.filter(Boolean).join(" ") || null;
  }

  private tipFor(said: { transcript: string; word: SpokenWordResult }): Promise<string | null> {
    const tip = this.tips.get(said.word.text) ?? this.write(said);
    this.tips.set(said.word.text, tip);
    return tip;
  }

  private async write({
    transcript,
    word,
  }: {
    transcript: string;
    word: SpokenWordResult;
  }): Promise<string | null> {
    const { step } = this.input;

    const { data, error } = await safeAsync(async () => {
      const words = await loadPracticeWords({
        learnerLanguage: step.learnerLanguage,
        lessonId: step.lessonId,
        targetLanguage: step.targetLanguage,
        words: [word],
      });

      return getSpokenAnswerExplanation({
        ...this.input,
        heard: transcript,
        normalizedHeard: normalizeTypedAnswer(transcript, getBaseLanguage(step.targetLanguage)),
        words,
      });
    });

    if (error) {
      reportFailure("Spoken answer tip failed", { error: withoutPayload(error) });
      return null;
    }

    return data;
  }
}
