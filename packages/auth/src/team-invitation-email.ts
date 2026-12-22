import { sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { EMAIL_MUTED_COLOR, EMAIL_TEXT_STYLE } from "./email-style";
import { getRequestTranslation } from "./translations/get-translations";

const BUTTON_STYLE =
  "display:inline-block;padding:10px 16px;border-radius:10px;background:#18181b;color:#ffffff;font-weight:500;text-decoration:none";

/** In the inviter's language, since the person invited may have no account yet. */
export async function sendTeamInvitation({
  company,
  email,
  inviter,
  url,
}: {
  company: string;
  email: string;
  inviter: string;
  url: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  const fill = (text: string) =>
    text.replace("{company}", () => company).replace("{inviter}", () => inviter);

  const { error } = await sendEmail({
    htmlBody: `<div style="${EMAIL_TEXT_STYLE}"><p style="margin:0 0 20px">${escapeHtml(fill(t.teamInvitationIntro))}</p><p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="${BUTTON_STYLE}">${escapeHtml(t.teamInvitationAction)}</a></p><p style="margin:0;font-size:12px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(t.teamInvitationExpiry)}</p></div>`,
    subject: fill(t.teamInvitationSubject),
    to: email,
  });

  if (error) {
    throw error;
  }
}
