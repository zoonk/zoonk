import { sendEmail } from "@zoonk/mailer";
import { formatPrice } from "@zoonk/utils/currency";
import { escapeHtml } from "@zoonk/utils/escape-html";
import {
  EMAIL_BUTTON_STYLE,
  EMAIL_MONO_FONT,
  EMAIL_MUTED_COLOR,
  EMAIL_TEXT_STYLE,
} from "./email-style";
import { getRequestTranslation, getTranslation } from "./translations/get-translations";

async function send(email: {
  html: string;
  replyTo?: string;
  subject: string;
  to: string;
}): Promise<void> {
  const { error } = await sendEmail({
    htmlBody: `<div style="${EMAIL_TEXT_STYLE}">${email.html}</div>`,
    replyTo: email.replyTo,
    subject: email.subject,
    to: email.to,
  });

  if (error) {
    throw error;
  }
}

function quiet(text: string): string {
  return `<p style="margin:0;font-size:12px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(text)}</p>`;
}

function button(label: string, url: string): string {
  return `<p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE}">${escapeHtml(label)}</a></p>`;
}

const LONGEST_NAME = 60;
const letters = new Intl.Segmenter();

/** A name its owner typed. */
function shortenName(name: string): string {
  const [end] = [...letters.segment(name)].slice(LONGEST_NAME);
  return end ? `${name.slice(0, end.index)}…` : name;
}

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
      .replace("{person}", () => shortenName(person))
      .replace("{email}", () => personEmail)
      .replace("{school}", () => school);

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(fill(t.schoolJoinIntro))}</p>${button(t.schoolJoinAction, url)}${quiet(t.schoolJoinIgnore)}`,
    replyTo: personEmail,
    subject: fill(t.schoolJoinSubject),
    to: email,
  });
}

/** In the inviter's language, since the person invited may have no account yet, unless the caller knows theirs. */
export async function sendSchoolInvitation({
  email,
  language,
  person,
  school,
  url,
}: {
  email: string;
  language?: string;
  person: string;
  school: string;
  url: string;
}): Promise<void> {
  const t = await (language ? getTranslation(language) : getRequestTranslation());

  const fill = (text: string) =>
    text.replace("{person}", () => person).replace("{school}", () => school);

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(fill(t.schoolInvitationIntro))}</p>${button(t.schoolInvitationAction, url)}${quiet(t.schoolInvitationExpiry)}`,
    subject: fill(t.schoolInvitationSubject),
    to: email,
  });
}

/** To whoever accepted to answer for a school's records, once our team checked it's them. */
export async function sendSchoolConfirmed({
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

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(t.schoolConfirmedIntro)}</p>${button(t.schoolConfirmedAction, url)}`,
    subject: fill(t.schoolConfirmedSubject),
    to: email,
  });
}

/** Before someone who is already signed in opens or changes what few people may. */
export async function sendSecondStepCode({
  code,
  email,
}: {
  code: string;
  email: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  await send({
    html: `<p style="margin:0 0 6px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(t.schoolCodeIntro)}</p><p style="margin:0 0 20px;font-family:${EMAIL_MONO_FONT};font-size:36px;line-height:1.1;font-weight:600;letter-spacing:0.08em">${code}</p>${quiet(t.schoolCodeDisclaimer)}`,
    subject: t.schoolCodeSubject.replace("{code}", () => code),
    to: email,
  });
}

function toDay(date: Date, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" }).format(date);
}

/** A month before a school's card is charged for another year, with what it would be today. */
export async function sendSchoolRenewal({
  amount,
  currency,
  email,
  language,
  on,
  school,
  students,
  url,
}: {
  /** In the currency's smallest unit. */
  amount: number;
  currency: string;
  email: string;
  language: string;
  on: Date;
  school: string;
  students: number;
  url: string;
}): Promise<void> {
  const t = await getTranslation(language);

  const fill = (text: string) =>
    text
      .replace("{amount}", () => formatPrice(amount, currency, language))
      .replace("{day}", () => toDay(on, language))
      .replace("{school}", () => school)
      .replace("{students}", () => new Intl.NumberFormat(language).format(students));

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(fill(t.schoolRenewalIntro))}</p>${button(t.schoolBillAction, url)}${quiet(t.schoolRenewalCount)}`,
    subject: fill(t.schoolRenewalSubject),
    to: email,
  });
}

/** Once for each bill that wasn't paid when it came. */
export async function sendSchoolPaymentFailed({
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

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(fill(t.schoolPaymentFailedIntro))}</p>${button(t.schoolBillAction, url)}`,
    subject: fill(t.schoolPaymentFailedSubject),
    to: email,
  });
}

/** The last word before a school's records go. */
export async function sendSchoolDeletionNotice({
  email,
  language,
  on,
  school,
  url,
}: {
  email: string;
  language: string;
  on: Date;
  school: string;
  url: string;
}): Promise<void> {
  const t = await getTranslation(language);

  const fill = (text: string) =>
    text.replace("{day}", () => toDay(on, language)).replace("{school}", () => school);

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(fill(t.schoolDeletionIntro))}</p>${button(t.schoolDeletionAction, url)}`,
    subject: fill(t.schoolDeletionSubject),
    to: email,
  });
}

/** The certificate of a school's deletion. It's the only copy, so it says everything by itself. */
export async function sendSchoolDeleted({
  email,
  language,
  on,
  people,
  school,
  schoolId,
}: {
  email: string;
  language: string;
  on: Date;
  people: number;
  school: string;
  schoolId: string;
}): Promise<void> {
  const t = await getTranslation(language);

  const fill = (text: string) =>
    text
      .replace("{day}", () => toDay(on, language))
      .replace("{people}", () => new Intl.NumberFormat(language).format(people))
      .replace("{school}", () => school);

  await send({
    html: `<p style="margin:0 0 20px">${escapeHtml(fill(t.schoolDeletedBody))}</p>${quiet(t.schoolDeletedCode.replace("{code}", () => schoolId))}`,
    subject: fill(t.schoolDeletedSubject),
    to: email,
  });
}
