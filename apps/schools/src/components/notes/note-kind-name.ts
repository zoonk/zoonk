"use client";

import { type NoteKind } from "@zoonk/core/schools/notes/note-kinds";
import { useExtracted } from "next-intl";

/** What a note says happened: the school's own words, or ours in the reader's language. */
export function useNoteKindName() {
  const t = useExtracted();

  const names: Partial<Record<string, string>> = {
    helped: t("Helped someone"),
    hurtSomeone: t("Hurt someone"),
    leftTheRoom: t("Left the room"),
    onThePhone: t("On the phone"),
    workedHard: t("Worked hard"),
  };

  return ({ key, name }: Pick<NoteKind, "key" | "name">) => name ?? names[key] ?? key;
}
