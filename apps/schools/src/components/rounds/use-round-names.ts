"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type SeenRound } from "@zoonk/core/schools/rounds/see-round";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** What an office's place calls its grades and subjects. */
export function useRoundNames({
  grades,
  languages,
  subjects,
}: Pick<SeenRound, "grades" | "languages" | "subjects">) {
  const language = useAppLocale();

  const nameIn = (
    list: readonly Pick<SeenRound["subjects"][number], "key" | "name">[],
    key: string,
  ) => {
    const found = list.find((one) => one.key === key);
    return found ? readName({ language, languages, name: found.name }) : key;
  };

  return {
    sayGrade: (key: string) => nameIn(grades, key),
    saySubject: (key: string) => nameIn(subjects, key),
  };
}
