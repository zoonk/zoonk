"use server";

import {
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
} from "@zoonk/core/schools/keys/class-keys";
import { emailClass } from "@zoonk/core/schools/keys/email-class";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";
import { runChange } from "./run-change";

export async function openClassCodeAction(sent: Unchecked<z.input<typeof openClassCode.input>>) {
  return runChange(openClassCode, sent);
}

export async function makeClassCardsAction(sent: Unchecked<z.input<typeof makeClassCards.input>>) {
  return runChange(makeClassCards, sent);
}

export async function openClassPicturesAction(
  sent: Unchecked<z.input<typeof openClassPictures.input>>,
) {
  return runChange(openClassPictures, sent);
}

export async function openStudentCardAction(
  sent: Unchecked<z.input<typeof openStudentCard.input>>,
) {
  return runChange(openStudentCard, sent);
}

export async function openStudentPicturesAction(
  sent: Unchecked<z.input<typeof openStudentPictures.input>>,
) {
  return runChange(openStudentPictures, sent);
}

export async function emailClassAction(sent: Unchecked<z.input<typeof emailClass.input>>) {
  return runChange(emailClass, sent);
}
