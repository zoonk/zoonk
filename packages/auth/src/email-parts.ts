import { sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import {
  EMAIL_BUTTON_STYLE,
  EMAIL_MONO_FONT,
  EMAIL_MUTED_COLOR,
  EMAIL_TEXT_STYLE,
} from "./email-style";

export function fillWords(text: string, values: Record<string, string>): string {
  return text.replaceAll(/\{(?<name>\w+)\}/gu, (slot, name: string) => values[name] ?? slot);
}

export function emailText(text: string): string {
  return `<p style="margin:0 0 20px">${escapeHtml(text)}</p>`;
}

export function emailButton(label: string, url: string): string {
  return `<p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE}">${escapeHtml(label)}</a></p>`;
}

/** What a code is for, then the code. */
export function emailCode(intro: string, code: string): string {
  return `<p style="margin:0 0 6px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(intro)}</p><p style="margin:0 0 20px;font-family:${EMAIL_MONO_FONT};font-size:36px;line-height:1.1;font-weight:600;letter-spacing:0.08em">${code}</p>`;
}

/** The last line, for whoever has a doubt. */
export function emailNote(text: string): string {
  return `<p style="margin:0;font-size:12px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(text)}</p>`;
}

export async function sendStyledEmail({
  parts,
  replyTo,
  subject,
  to,
}: {
  parts: string[];
  replyTo?: string;
  subject: string;
  to: string;
}): Promise<void> {
  const { error } = await sendEmail({
    htmlBody: `<div style="${EMAIL_TEXT_STYLE}">${parts.join("")}</div>`,
    replyTo,
    subject,
    to,
  });

  if (error) {
    throw error;
  }
}

/** One line, what to do about it, and in small what else to know. `{names}` in the words are filled in. */
export async function sendLetter({
  action,
  email,
  intro,
  note,
  replyTo,
  subject,
  values,
}: {
  action?: { label: string; url: string };
  email: string;
  intro: string;
  note?: string;
  replyTo?: string;
  subject: string;
  values: Record<string, string>;
}): Promise<void> {
  await sendStyledEmail({
    parts: [
      emailText(fillWords(intro, values)),
      ...(action ? [emailButton(action.label, action.url)] : []),
      ...(note ? [emailNote(fillWords(note, values))] : []),
    ],
    replyTo,
    subject: fillWords(subject, values),
    to: email,
  });
}
