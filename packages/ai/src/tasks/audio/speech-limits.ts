/** Both providers return 24 kHz, 16-bit mono WAV. */
const WAV_BYTES_PER_SECOND = 48_000;
const WAV_HEADER_BYTES = 44;
const WAV_HEADER_ALLOWANCE_BYTES = 1024;

/** Even a one-letter clip may take this long, with the pauses a voice leaves around it. */
const MIN_MAX_SECONDS = 18;

/**
 * A whole syllable in one character: a Han character, a kana, a Hangul block, a syllabary's sign or
 * a digit. Learner-paced Mandarin and Japanese passages read at 3.1 to 5 a second (Nov 2026).
 */
const SYLLABLE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\p{Script=Yi}\p{Script=Ethiopic}\p{Script=Cherokee}\p{Script=Canadian_Aboriginal}\p{Script=Vai}\p{Nd}]/gu;

/**
 * A letter that carries a vowel the text doesn't write, as in Hebrew, Arabic, Hindi or Thai. Long
 * Hebrew passages read at 9.3 letters a second and up, against 9 and up in Latin (Nov 2026).
 */
const VOWEL_CARRYING_LETTER =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Thai}\p{Script=Lao}\p{Script=Tibetan}\p{Script=Myanmar}\p{Script=Khmer}\p{Script=Meetei_Mayek}\p{Script=Javanese}\p{Script=Balinese}\p{Script=Buginese}]/gu;

/**
 * Slower than any voice reads aloud, so audio longer than this means the model read something
 * else. Still fast enough that reading the instructions aloud (about 50 seconds) before a long
 * passage goes over.
 */
const SYLLABLES_PER_SECOND = 2.5;
const VOWEL_CARRYING_LETTERS_PER_SECOND = 6;
const OTHER_CHARACTERS_PER_SECOND = 8;

const CHARACTER = /./gsu;

function count(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

/** How long the slowest correct reading of the text takes, before any pause around it. */
export function getSlowestReadingSeconds(text: string): number {
  const syllables = count(text, SYLLABLE);
  const rest = text.replaceAll(SYLLABLE, "");
  const vowelCarryingLetters = count(rest, VOWEL_CARRYING_LETTER);
  const others = count(rest, CHARACTER) - vowelCarryingLetters;

  return (
    syllables / SYLLABLES_PER_SECOND +
    vowelCarryingLetters / VOWEL_CARRYING_LETTERS_PER_SECOND +
    others / OTHER_CHARACTERS_PER_SECOND
  );
}

/**
 * A model that reads its instructions aloud, or keeps talking, returns far more audio than the text
 * needs, so longer audio falls through to the next model.
 */
export function getMaxSeconds(text: string): number {
  return Math.max(MIN_MAX_SECONDS, Math.ceil(getSlowestReadingSeconds(text)));
}

export function assertExpectedAudioSize({
  audio,
  maxSeconds,
  model,
}: {
  audio: Uint8Array;
  maxSeconds: number;
  model: string;
}) {
  const maxBytes = maxSeconds * WAV_BYTES_PER_SECOND + WAV_HEADER_ALLOWANCE_BYTES;

  if (audio.byteLength <= maxBytes) {
    return;
  }

  throw new Error(
    `${model} returned oversized audio: ${audio.byteLength} bytes. Expected at most ${maxBytes} bytes.`,
  );
}

/** Read from its size, so a clip that won't decode is still priced. */
export function getWavSeconds(audio: Uint8Array): number {
  return Math.max(0, audio.byteLength - WAV_HEADER_BYTES) / WAV_BYTES_PER_SECOND;
}
