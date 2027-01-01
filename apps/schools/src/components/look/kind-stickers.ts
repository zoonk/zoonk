import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";

/**
 * One sticker for each kind of thing, the same on every page. Lessons and topics have their own.
 *
 * @lintignore Knip doesn't see the script that draws the phones' pictures from this.
 */
export const KIND_STICKERS = {
  activity: "fabric scissors",
  ai: "light bulb",
  askAdult: "hand",
  askClass: "megaphone",
  bill: "credit card",
  call: "telephone",
  classRecord: "notice board",
  file: "camera",
  giveWork: "backpack",
  goal: "flag",
  grades: "bar chart",
  health: "stethoscope",
  helpers: "handshake",
  home: "house",
  hours: "clock",
  laptop: "laptop",
  late: "alarm clock",
  lesson: "book",
  library: "bookshelf",
  loginCard: "id badge",
  loginCode: "key",
  message: "envelope",
  minutes: "stopwatch",
  missed: "backpack",
  notes: "sticky note",
  nothing: "sun",
  notice: "notice board",
  onTheWay: "school bus",
  papers: "printer",
  plan: "calendar",
  practice: "puzzle piece",
  quickCheck: "megaphone",
  readAloud: "microphone",
  records: "padlock",
  reportCard: "certificate",
  school: "school building",
  sick: "thermometer",
  somethingElse: "pencil",
  spreadsheet: "computer",
  talk: "speech bubble",
  test: "exam paper",
  theirWork: "notebook",
  training: "graduation cap",
  unknown: "magnifying glass",
  wall: "blackboard",
  worksheet: "contract",
  writing: "pencil",
} as const satisfies Readonly<Record<string, StickerName>>;

export type PictureKind = keyof typeof KIND_STICKERS;

export function getKindPicture(kind: PictureKind) {
  return getSticker(KIND_STICKERS[kind]);
}

/**
 * By the keys every place gives its subjects. A place's own subject is a book.
 *
 * @lintignore Knip doesn't see the script that draws the phones' pictures from this.
 */
export const SUBJECT_STICKERS: Readonly<Record<string, StickerName>> = {
  art: "paintbrush",
  arts: "paintbrush",
  biology: "leaf",
  chemistry: "flask",
  computing: "computer",
  geography: "globe",
  history: "scroll",
  language: "open book",
  math: "calculator",
  music: "guitar",
  philosophy: "quill",
  "physical-education": "running shoe",
  physics: "atom",
  science: "microscope",
  "social-studies": "scroll",
  sociology: "quill",
};

/**
 * Subjects that are a language, which are the school's own or one it learns.
 *
 * @lintignore Knip doesn't see the script that draws the phones' pictures from this.
 */
export const LANGUAGE_SUBJECTS: Readonly<Record<string, string>> = {
  english: "en",
  portuguese: "pt",
  spanish: "es",
};

/** A language is read in where it's the school's own (its first one), and spoken where it's learned. */
export function getSubjectPicture({
  languages = [],
  subjectKey,
}: {
  languages?: readonly string[];
  subjectKey: string | null;
}) {
  const language = LANGUAGE_SUBJECTS[subjectKey ?? ""];

  if (language) {
    const isOwn = languages.length === 0 || languages[0]?.startsWith(language);
    return getSticker(isOwn ? "open book" : "speech bubble");
  }

  return getSticker(SUBJECT_STICKERS[subjectKey ?? ""] ?? "book");
}
