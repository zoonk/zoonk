import { z } from "zod";
import { pickFamilyLanguage } from "./family-words";
import words from "./reading-notice.json";

/**
 * What families read about a device that listens to their children, in every language they read. Written ahead, since
 * a family's say rests on it: each sentence is true of the code, and no model stands between it and them.
 */
const NOTICE = z.record(z.string(), z.array(z.string()).min(1)).parse(words);

export function getReadingNotice(language: string): string[] {
  const notice = NOTICE[pickFamilyLanguage([language])];

  if (!notice) {
    throw new Error("English is missing from the notice about reading aloud");
  }

  return notice;
}
