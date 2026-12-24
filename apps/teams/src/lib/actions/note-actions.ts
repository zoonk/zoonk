"use server";

import { changeOwn, runOwnCapability } from "@zoonk/core/teams/access/run-own-capability";
import { answerNote } from "@zoonk/core/teams/notes/answer-notes";
import {
  openNotePhoto,
  type sayItsWrong,
  seeWhoKeeps,
} from "@zoonk/core/teams/notes/say-its-wrong";
import { sendItsWrong } from "@zoonk/core/teams/notes/send-its-wrong";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, NOT_FOUND } from "./change-for";

/** Who reads what somebody is about to write, so the button says it before they do. */
export async function seeWhoKeepsAction(company: Unchecked<string>, givenId: Unchecked<string>) {
  if (typeof company !== "string") {
    return null;
  }

  const answer = await runOwnCapability({ capability: seeWhoKeeps, company, sent: { givenId } });
  return answer.status === "ready" ? seeWhoKeeps.output.parse(answer.data).keeper : null;
}

export async function openPhotoAction(company: Unchecked<string>, fileName: Unchecked<string>) {
  if (typeof company !== "string") {
    return null;
  }

  const answer = await runOwnCapability({ capability: openNotePhoto, company, sent: { fileName } });
  return answer.status === "ready" ? openNotePhoto.output.parse(answer.data) : null;
}

export async function sayItsWrongAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof sayItsWrong>>,
) {
  return typeof company === "string"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its own schema reads what was sent.
      sendItsWrong({ company, input: input as Input<typeof sayItsWrong> })
    : NOT_FOUND;
}

export async function answerNoteAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof answerNote>>,
) {
  return typeof company === "string"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its own schema reads what was sent.
      changeOwn(answerNote, { company, input: input as Input<typeof answerNote> })
    : NOT_FOUND;
}
