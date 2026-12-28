import { type RefusedUsage } from "../../../entitlements/contract";

/** Words a write puts in front of others, under the row or the field they're in. */
export type PageWord = { id: string; text: string };

export type WordsCheck = RefusedUsage | { ids: string[]; status: "refused" } | { status: "passed" };

/** Nothing new shows on a public page until a check passes it, so with none there's no public edit. */
export async function checkShownWords(_shown: {
  userId: string;
  words: PageWord[];
}): Promise<WordsCheck> {
  throw new Error("Nothing checks what a public page says yet");
}
