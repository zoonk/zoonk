import "server-only";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { romanizeSpeech } from "@zoonk/ai/tasks/language/romanize-speech";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { getBaseLanguage, isWrittenInLatin } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { trimPunctuation } from "@zoonk/utils/string";
import { isMandarin } from "./mandarin";
import { alignLine } from "./tile-romanizations";

type Line = { language: string; romanization: string; text: string };

/** What the line already says about each word of `heard`, or null when one of them isn't in it. */
function soundFromLine({ heard, line }: { heard: string; line: Line }): string | null {
  const key = (word: string) => normalizeTypedAnswer(word, getBaseLanguage(line.language));

  const sounds = new Map(
    alignLine({ line: line.text, romanization: line.romanization })?.map(([word, sound]) => [
      key(word),
      sound,
    ]),
  );

  const words = heard.split(/\s+/u).filter((word) => trimPunctuation(word));
  const said = words.flatMap((word) => sounds.get(key(word)) ?? []);

  return said.length > 0 && said.length === words.length ? said.join(" ") : null;
}

/** How what was heard sounds, written as the line's own sound is. Null when nobody could write it. */
export class SoundOfSpeech {
  private readonly line: Line | null;
  private readonly sounds = new Map<string, Promise<string | null>>();
  private readonly userId: string;

  constructor({
    expected,
    language,
    romanization,
    userId,
  }: {
    expected: string;
    language: string;
    romanization?: string | null;
    userId: string;
  }) {
    this.line =
      romanization && !isWrittenInLatin(expected)
        ? { language, romanization, text: expected }
        : null;

    this.userId = userId;
  }

  read(heard: string): Promise<string | null> {
    const { line } = this;

    if (!line || isWrittenInLatin(heard)) {
      return Promise.resolve(null);
    }

    const key = normalizeTypedAnswer(heard, getBaseLanguage(line.language)).replaceAll(" ", "");
    const sound = this.sounds.get(key) ?? this.write({ heard, line });
    this.sounds.set(key, sound);
    return sound;
  }

  private async write({ heard, line }: { heard: string; line: Line }): Promise<string | null> {
    if (isMandarin(line.language)) {
      const { pinyinOf } = await import("./mandarin-reading");
      return pinyinOf(heard);
    }

    const known = soundFromLine({ heard, line });

    if (known) {
      return known;
    }

    const { data, error } = await safeAsync(() =>
      romanizeSpeech({
        analytics: { contentScope: "personal", distinctId: this.userId },
        heard,
        language: line.language,
        line: line.text,
        lineSound: line.romanization,
      }),
    );

    if (error) {
      logWarning("Couldn't write how a recording sounds", withoutPayload(error));
      return null;
    }

    return data.data.sound || null;
  }
}
