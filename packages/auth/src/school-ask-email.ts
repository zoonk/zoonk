import { sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { EMAIL_BUTTON_STYLE, EMAIL_TEXT_STYLE } from "./email-style";
import { getTranslation } from "./translations/get-translations";

/**
 * To whoever a school named to answer when a student needs a person. It names no student: an inbox may be
 * open on a shared screen, and the page says who once they sign in.
 */
export async function sendSchoolAsk({
  email,
  language,
  school,
  url,
}: {
  email: string;
  language: string;
  school: string;
  url: string;
}): Promise<void> {
  const t = await getTranslation(language);
  const fill = (text: string) => text.replace("{school}", () => school);

  const { error } = await sendEmail({
    htmlBody: `<div style="${EMAIL_TEXT_STYLE}"><p style="margin:0 0 20px">${escapeHtml(fill(t.schoolAskIntro))}</p><p style="margin:0"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE}">${escapeHtml(t.schoolAskAction)}</a></p></div>`,
    subject: fill(t.schoolAskSubject),
    to: email,
  });

  if (error) {
    throw error;
  }
}
