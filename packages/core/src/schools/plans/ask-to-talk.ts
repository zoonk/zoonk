import "server-only";
import { sendEmail } from "@zoonk/mailer";
import { logWarning } from "@zoonk/utils/logger";
import { ADMIN_URL } from "@zoonk/utils/url";
import { z } from "zod";
import { askForContract } from "../../contracts/ask-for-contract";

/** Whom our own people read about schools at. */
export const SCHOOLS_TEAM = "hello@zoonk.com";
const MAX_TEXT = 200;
const MAX_WORDS = 2000;
/** One line, since the first is the email's subject and the request's name in Admin. */
const line = z
  .string()
  .trim()
  .max(MAX_TEXT)
  .regex(/^[^\r\n]*$/u);

const text = line.min(1);
const optional = line.nullable();

const email = z.string().trim().toLowerCase().pipe(z.email().max(MAX_TEXT));

export const askToTalkSchema = z.strictObject({
  email,
  name: text,
  /** The school, the town, the district or the network. */
  network: text,
  phone: optional,
  role: optional,
  words: z.string().trim().max(MAX_WORDS).nullable(),
});

/** Anybody's words from the public pages: a parent, a teacher, someone who is only curious. */
export const writeToUsSchema = z.strictObject({
  email,
  name: text,
  school: optional,
  words: z.string().trim().min(1).max(MAX_WORDS),
});

/** It lives only in the email, so one that doesn't leave throws. The caller has checked it isn't a bot. */
export async function writeToUs(input: z.output<typeof writeToUsSchema>): Promise<void> {
  const { name, school, words } = input;

  const { error } = await sendEmail({
    replyTo: input.email,
    subject: `Schools: a message from ${name}`,
    textBody: [words, "", [name, school].filter(Boolean).join(", "), input.email].join("\n"),
    to: SCHOOLS_TEAM,
  });

  if (error) {
    throw error;
  }
}

/**
 * A school, a town or a network that wants to talk before anything else. It waits first in Admin's Schools,
 * and the team hears by email. The caller has checked it isn't a bot. An email that fails is only a warning:
 * Admin already has it.
 */
export async function askToTalk(input: z.output<typeof askToTalkSchema>): Promise<void> {
  const { email: from, name, network, phone, role, words } = input;
  const askedFor = [network, words].filter(Boolean).join("\n");

  const { id, isNew } = await askForContract({
    asked: {
      askedFor,
      contactEmail: from,
      contactName: name,
      contactPhone: phone || null,
      contactRole: role || null,
    },
    product: "schools",
  });

  if (!isNew) {
    return;
  }

  const { error } = await sendEmail({
    replyTo: from,
    subject: `Schools: ${network} wants to talk`,
    textBody: [
      askedFor,
      "",
      [name, role].filter(Boolean).join(", "),
      [from, phone].filter(Boolean).join(", "),
      "",
      new URL(`/schools/${id}`, ADMIN_URL).toString(),
    ].join("\n"),
    to: SCHOOLS_TEAM,
  });

  if (error) {
    logWarning("Failed to email the team about a school that wants to talk", { error, id });
  }
}
