import { sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { EMAIL_BUTTON_STYLE, EMAIL_MUTED_COLOR, EMAIL_TEXT_STYLE } from "./email-style";
import { getRequestTranslation } from "./translations/get-translations";

/** To whoever decides who works at a school, from someone who says they do. Replies go to that person. */
export async function sendSchoolJoinRequest({
  email,
  person,
  personEmail,
  school,
  url,
}: {
  email: string;
  person: string;
  personEmail: string;
  school: string;
  url: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  const fill = (text: string) =>
    text
      .replace("{person}", () => person)
      .replace("{email}", () => personEmail)
      .replace("{school}", () => school);

  const { error } = await sendEmail({
    htmlBody: `<div style="${EMAIL_TEXT_STYLE}"><p style="margin:0 0 20px">${escapeHtml(fill(t.schoolJoinIntro))}</p><p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE}">${escapeHtml(t.schoolJoinAction)}</a></p><p style="margin:0;font-size:12px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(t.schoolJoinIgnore)}</p></div>`,
    replyTo: personEmail,
    subject: fill(t.schoolJoinSubject),
    to: email,
  });

  if (error) {
    throw error;
  }
}
