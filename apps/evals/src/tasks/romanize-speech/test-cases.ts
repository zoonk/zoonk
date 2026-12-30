import { type TestCase } from "@/lib/types";

export type RomanizeSpeechInput = {
  heard: string;
  language: string;
  line: string;
  lineSound: string;
};

/** The sound of each case, by its letters: spaces, hyphens and punctuation aren't scored. */
export type RomanizeSpeechExpected = { sound: string };

const AGAIN = {
  line: "すみません、 もういちど おねがいします",
  lineSound: "sumimasen, mōichido onegaishimasu",
};

const NAME = { line: "おなまえは なんですか", lineSound: "onamae-wa nan-desu-ka" };

export const TEST_CASES: TestCase<RomanizeSpeechExpected, RomanizeSpeechInput>[] = [
  {
    expected: { sound: "sumimasen, mōichido onegaishimasu" },
    id: "ja-same-line-in-kanji",
    userInput: { ...AGAIN, heard: "すみません、もう一度お願いします。", language: "ja" },
  },
  {
    expected: { sound: "mōichido onegaishimasu" },
    id: "ja-words-left-out",
    userInput: { ...AGAIN, heard: "もう一度お願いします。", language: "ja" },
  },
  {
    expected: { sound: "sumimasen, yukkuri onegaishimasu" },
    id: "ja-another-word",
    userInput: { ...AGAIN, heard: "すみません、ゆっくりお願いします。", language: "ja" },
  },
  {
    expected: { sound: "arigatō gozaimasu, suzuki-san" },
    id: "ja-another-name",
    userInput: {
      heard: "ありがとうございます、鈴木さん。",
      language: "ja",
      line: "ありがとうございます、 たなかさん",
      lineSound: "arigatō gozaimasu, tanaka-san",
    },
  },
  {
    expected: { sound: "aa, namae-wa nan-desu-ka" },
    id: "ja-nearly-the-line",
    userInput: { ...NAME, heard: "ああ、名前は何ですか?", language: "ja" },
  },
  {
    expected: { sound: "iie, kekkō desu" },
    id: "ja-long-vowel-the-line-lacks",
    userInput: {
      heard: "いいえ、結構です。",
      language: "ja",
      line: "はい、 おねがいします",
      lineSound: "hai, onegaishimasu",
    },
  },
  {
    expected: { sound: "tōkyō-made ikura-desu-ka" },
    id: "ja-long-vowels-in-a-place",
    userInput: {
      heard: "東京までいくらですか。",
      language: "ja",
      line: "えきまで いくらですか",
      lineSound: "eki-made ikura-desu-ka",
    },
  },
  {
    expected: { sound: "mul han jan juseyo" },
    id: "ko-another-word",
    userInput: {
      heard: "물 한 잔 주세요.",
      language: "ko",
      line: "커피 한 잔 주세요.",
      lineSound: "keopi han jan juseyo",
    },
  },
];
