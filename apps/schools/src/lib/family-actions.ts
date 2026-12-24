"use server";

import { announceAbsence } from "@zoonk/core/schools/absences/announce-absence";
import { recordAiChoice, sayAiChoice } from "@zoonk/core/schools/ai/family-no";
import {
  type FamilyCodeAnswer,
  askFamilyCode,
  passFamilyCode,
} from "@zoonk/core/schools/families/family-code";
import {
  answerFamilyRequest,
  askForAdult,
  chooseLanguage,
} from "@zoonk/core/schools/families/family-people";
import {
  askNewContact,
  passNewContact,
  removeOwnContact,
} from "@zoonk/core/schools/families/own-contacts";
import { bookTogether } from "@zoonk/core/schools/meetings/book-meeting";
import { startSendingMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { askToCorrectAlert } from "@zoonk/core/schools/people/health-notes";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { cookies } from "next/headers";
import { z } from "zod";
import { runChange } from "./run-change";

const MAX_LINK = 120;
const MAX_ADDRESS = 200;
const link = z.string().max(MAX_LINK);
const code = z.string().regex(/^\d{6}$/u);

export async function askFamilyCodeAction(sent: Unchecked<string>) {
  const parsed = link.safeParse(sent);
  return parsed.success ? askFamilyCode(parsed.data) : { status: "notFound" as const };
}

const codeSchema = z.strictObject({ code, joinsAccount: z.boolean(), link });

/** The token goes in a cookie no script reads, and never in the answer. */
export async function passFamilyCodeAction(
  sent: Unchecked<z.input<typeof codeSchema>>,
): Promise<Exclude<FamilyCodeAnswer, { status: "ready" }> | { status: "ready" }> {
  const parsed = codeSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "wrong" };
  }

  const answer = await passFamilyCode(parsed.data);

  if (answer.status !== "ready") {
    return answer;
  }

  const jar = await cookies();

  jar.set(SCHOOL_SESSION_COOKIE, answer.token, {
    expires: answer.endsAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });

  return { status: "ready" };
}

export async function askForAdultAction(sent: Unchecked<z.input<typeof askForAdult.input>>) {
  return runChange(askForAdult, sent);
}

export async function answerFamilyRequestAction(
  sent: Unchecked<z.input<typeof answerFamilyRequest.input>>,
) {
  return runChange(answerFamilyRequest, sent);
}

export async function askToCorrectAlertAction(
  sent: Unchecked<z.input<typeof askToCorrectAlert.input>>,
) {
  return runChange(askToCorrectAlert, sent);
}

export async function chooseLanguageAction(sent: Unchecked<z.input<typeof chooseLanguage.input>>) {
  return runChange(chooseLanguage, sent);
}

export async function removeOwnContactAction(
  sent: Unchecked<z.input<typeof removeOwnContact.input>>,
) {
  return runChange(removeOwnContact, sent);
}

export async function announceAbsenceAction(
  sent: Unchecked<z.input<typeof announceAbsence.input>>,
) {
  return runChange(announceAbsence, sent);
}

export async function bookTogetherAction(sent: Unchecked<z.input<typeof bookTogether.input>>) {
  return runChange(bookTogether, sent);
}

const newContactSchema = z.strictObject({
  address: z.string().trim().min(1).max(MAX_ADDRESS),
  personId: uuidSchema(),
});

export async function askNewContactAction(sent: Unchecked<z.input<typeof newContactSchema>>) {
  const parsed = newContactSchema.safeParse(sent);
  return parsed.success ? askNewContact(parsed.data) : { status: "unreadable" as const };
}

const provenSchema = newContactSchema.extend({ code });

export async function passNewContactAction(sent: Unchecked<z.input<typeof provenSchema>>) {
  const parsed = provenSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "wrong" as const };
  }

  const { status } = await passNewContact(parsed.data);

  if (status === "ready") {
    startSendingMessages();
  }

  return { status };
}

export async function sayAiChoiceAction(sent: Unchecked<z.input<typeof sayAiChoice.input>>) {
  return runChange(sayAiChoice, sent);
}

export async function recordAiChoiceAction(sent: Unchecked<z.input<typeof recordAiChoice.input>>) {
  return runChange(recordAiChoice, sent);
}
