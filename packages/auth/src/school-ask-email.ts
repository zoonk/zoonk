import { sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { EMAIL_BUTTON_STYLE, EMAIL_TEXT_STYLE } from "./email-style";
import { getTranslation } from "./translations/get-translations";

type ToTeam = { email: string; language: string; school: string; url: string };

/** One line and one button. What it's about waits behind the sign-in: an inbox may be open on a shared screen. */
async function sendToTeam({
  action,
  email,
  intro,
  subject,
  url,
}: Pick<ToTeam, "email" | "url"> & {
  action: string;
  intro: string;
  subject: string;
}): Promise<void> {
  const { error } = await sendEmail({
    htmlBody: `<div style="${EMAIL_TEXT_STYLE}"><p style="margin:0 0 20px">${escapeHtml(intro)}</p><p style="margin:0"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE}">${escapeHtml(action)}</a></p></div>`,
    subject,
    to: email,
  });

  if (error) {
    throw error;
  }
}

/** To whoever a school named to answer when a student needs a person. It names no student. */
export async function sendSchoolAsk({ email, language, school, url }: ToTeam): Promise<void> {
  const t = await getTranslation(language);
  const fill = (text: string) => text.replace("{school}", () => school);

  await sendToTeam({
    action: t.schoolAskAction,
    email,
    intro: fill(t.schoolAskIntro),
    subject: fill(t.schoolAskSubject),
    url,
  });
}

/** To the office, when a family didn't know their child wasn't at school. It names no student either. */
export async function sendSchoolAlarm({ email, language, school, url }: ToTeam): Promise<void> {
  const t = await getTranslation(language);
  const fill = (text: string) => text.replace("{school}", () => school);

  await sendToTeam({
    action: t.schoolAlarmAction,
    email,
    intro: fill(t.schoolAlarmIntro),
    subject: fill(t.schoolAlarmSubject),
    url,
  });
}

/** To the office, once, when a family wrote about a child who isn't at school and somebody has to read it. */
export async function sendSchoolWords({ email, language, school, url }: ToTeam): Promise<void> {
  const t = await getTranslation(language);
  const fill = (text: string) => text.replace("{school}", () => school);

  await sendToTeam({
    action: t.schoolWordsAction,
    email,
    intro: fill(t.schoolWordsIntro),
    subject: fill(t.schoolWordsSubject),
    url,
  });
}
