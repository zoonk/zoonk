import "server-only";
import { sendEmail } from "@zoonk/mailer";
import { logWarning } from "@zoonk/utils/logger";
import { ADMIN_URL } from "@zoonk/utils/url";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";

/** It waits in Admin's Schools too, so an email that fails is only a warning. */
export async function tellTeam({
  schoolId,
  subject,
  words,
}: {
  schoolId: string;
  subject: string;
  words: string;
}): Promise<void> {
  const { error } = await sendEmail({
    subject: `Schools: ${subject}`,
    textBody: [words, "", new URL(`/schools/${schoolId}`, ADMIN_URL).toString()].join("\n"),
    to: SCHOOLS_TEAM,
  });

  if (error) {
    logWarning("Failed to email the team about a teacher alone", { error, schoolId });
  }
}
