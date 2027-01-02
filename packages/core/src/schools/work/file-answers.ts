/** The ways a student may hand something in, for a teacher to pick from. */
export const FILE_ANSWERS = ["photo", "text", "voice", "file"] as const;
export type FileAnswer = (typeof FILE_ANSWERS)[number];

/** The longest a teacher's own words for it may be. */
export const MAX_PROMPT = 4000;
