"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { removeNote, saveNote } from "@zoonk/core/schools/notes/person-notes";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const noteSchema = z.object({
  familySees: z.boolean(),
  key: z.string(),
  kind: z.string(),
  personId: z.string(),
  words: z.string(),
});

/** The note's id, so it can be taken back. Null when it couldn't be saved. */
export async function saveNoteAction(
  input: Unchecked<z.input<typeof noteSchema>>,
): Promise<string | null> {
  const sent = noteSchema.safeParse(input);

  if (!sent.success) {
    return null;
  }

  const { familySees, key, kind, personId, words } = sent.data;
  const answer = await changeSchool(saveNote, { familySees, kind, personId, words }, { key });
  return answer.status === "ready" ? answer.data.id : null;
}

const removeSchema = z.object({ noteId: z.string(), personId: z.string() });

export async function removeNoteAction(
  input: Unchecked<z.input<typeof removeSchema>>,
): Promise<boolean> {
  const sent = removeSchema.safeParse(input);

  if (!sent.success) {
    return false;
  }

  const { noteId, personId } = sent.data;
  const { status } = await changeSchool(removeNote, { noteId, personId });
  return status === "ready";
}
