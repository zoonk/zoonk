"use client";

import { type PracticeMood, type PracticePerson } from "@zoonk/core/practice/practice-person";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";

/** Who they are, in one line: "Diane, a customer". */
export function useWho() {
  const t = useExtracted();

  return ({ name, relation }: Pick<PracticePerson, "name" | "relation">): string =>
    relation
      ? t({
          description:
            "Under an invented person's face: their name and who they are to whoever practices, as in “Diane, a customer”.",
          message: "{name}, {relation}",
          values: { name: getFirstName(name), relation },
        })
      : getFirstName(name);
}

/** What somebody says, in quotation marks, where a piece takes only text. */
export function useSaid() {
  const t = useExtracted();

  return (words: string): string =>
    t({
      description:
        "Somebody's own words in quotation marks. {words} is a sentence such as “It’s too expensive.”",
      message: "“{words}”",
      values: { words },
    });
}

/** How their face reads, for whoever can't see it. */
export function useMoodWords() {
  const t = useExtracted();

  return (name: string, mood: PracticeMood): string =>
    ({
      angry: t({
        description:
          "For screen readers, in a practice: how the other person's face looks now. {name} is an invented person, such as Diane.",
        message: "{name} looks angry",
        values: { name },
      }),
      annoyed: t({
        description:
          "For screen readers, in a practice: how the other person's face looks now. {name} is an invented person, such as Diane.",
        message: "{name} looks annoyed",
        values: { name },
      }),
      gone: t({
        description:
          "For screen readers, in a practice: how the other person's face looks now. {name} is an invented person, such as Diane.",
        message: "{name} has had enough",
        values: { name },
      }),
      leaving: t({
        description:
          "For screen readers, in a practice: how the other person's face looks now. {name} is an invented person, such as Diane.",
        message: "{name} is about to leave",
        values: { name },
      }),
      listening: t({
        description:
          "For screen readers, in a practice: how the other person's face looks now. {name} is an invented person, such as Diane.",
        message: "{name} looks calm",
        values: { name },
      }),
      warm: t({
        description:
          "For screen readers, in a practice: how the other person's face looks now. {name} is an invented person, such as Diane.",
        message: "{name} looks glad",
        values: { name },
      }),
    })[mood];
}
