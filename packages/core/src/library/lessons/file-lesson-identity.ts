import { normalizeString } from "@zoonk/utils/string";

const FILE_KEY = "file-lesson:";

export function getFileLessonIdentityKey({
  sourceId,
  title,
}: {
  sourceId: string;
  title: string;
}): string {
  return `${FILE_KEY}${sourceId}:${normalizeString(title)}`;
}

/** A school's own lesson, from a teacher's file: nobody there changes it line by line, as a company does with its lessons. */
export function isFileLessonIdentityKey(identityKey: string): boolean {
  return identityKey.startsWith(FILE_KEY);
}
