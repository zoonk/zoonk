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

export const askToTalkSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(MAX_TEXT)),
  name: text,
  /** The town, the district or the network. */
  network: text,
  phone: optional,
  role: optional,
  words: z.string().trim().max(MAX_WORDS).nullable(),
});

/**
 * A town, a district or a network that wants to talk before anything else. It waits first in Admin's Schools,
 * and the team hears by email. The caller has checked it isn't a bot. An email that fails is only a warning:
 * Admin already has it.
 */
export async function askToTalk(input: z.output<typeof askToTalkSchema>): Promise<void> {
  const { email, name, network, phone, role, words } = input;
  const askedFor = [network, words].filter(Boolean).join("\n");

  const { id, isNew } = await askForContract({
    asked: {
      askedFor,
      contactEmail: email,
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
    replyTo: email,
    subject: `Schools: ${network} wants to talk`,
    textBody: [
      askedFor,
      "",
      [name, role].filter(Boolean).join(", "),
      [email, phone].filter(Boolean).join(", "),
      "",
      new URL(`/schools/${id}`, ADMIN_URL).toString(),
    ].join("\n"),
    to: SCHOOLS_TEAM,
  });

  if (error) {
    logWarning("Failed to email the team about a school that wants to talk", { error, id });
  }
}
