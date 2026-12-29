import { sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import {
  EMAIL_BUTTON_STYLE,
  EMAIL_MONO_FONT,
  EMAIL_MUTED_COLOR,
  EMAIL_TEXT_STYLE,
} from "./email-style";
import { getRequestTranslation, getTranslation } from "./translations/get-translations";

function fill(text: string, values: Record<string, string>): string {
  return text.replaceAll(/\{(?<name>\w+)\}/gu, (slot, name: string) => values[name] ?? slot);
}

function quiet(text: string): string {
  return `<p style="margin:0;font-size:12px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(text)}</p>`;
}

async function send(email: { html: string; replyTo?: string; subject: string; to: string }) {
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

/** Replies go nowhere: a help desk that turns mail into tickets can't answer with the code in it. */
async function sendCode({
  code,
  facts,
  intro,
  replyTo,
  subject,
  to,
}: {
  code: string;
  facts: string;
  intro: string;
  replyTo: string;
  subject: string;
  to: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  await send({
    html: `<p style="margin:0 0 6px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(intro)}</p><p style="margin:0 0 20px;font-family:${EMAIL_MONO_FONT};font-size:36px;line-height:1.1;font-weight:600;letter-spacing:0.08em">${code}</p><p style="margin:0 0 24px">${escapeHtml(facts)}</p>${quiet(t.brandClaimCodeDisclaimer)}`,
    replyTo,
    subject,
    to,
  });
}

export async function sendBrandClaimCode({
  code,
  domain,
  proves,
  replyTo,
  signsIn,
  to,
}: {
  code: string;
  domain: string;
  /** The page of `domain`, or that the website is the company's too. */
  proves: "page" | "website";
  replyTo: string;
  /** Whoever enters it is logged in to `to`'s account, so the email says so. */
  signsIn: boolean;
  to: string;
}): Promise<void> {
  const t = await getRequestTranslation();
  const words = proves === "page" ? t.brandClaimCodeIntro : t.brandWebsiteCodeIntro;

  await sendCode({
    code,
    facts: [t.brandClaimCodeExpiry, ...(signsIn ? [t.brandClaimCodeSignsIn] : [])].join(" "),
    intro: fill(words, { domain }),
    replyTo,
    subject: fill(t.brandClaimCodeSubject, { code, domain }),
    to,
  });
}

/** To the work address someone says is theirs: it shows a company's logo on their own page. */
export async function sendWorkEmailCode({
  code,
  company,
  replyTo,
  to,
}: {
  code: string;
  company: string;
  replyTo: string;
  to: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  await sendCode({
    code,
    facts: t.brandClaimCodeExpiry,
    intro: fill(t.workEmailCodeIntro, { company }),
    replyTo,
    subject: fill(t.workEmailCodeSubject, { code, company }),
    to,
  });
}

const NEWS = {
  /** To the company's postmaster: someone with one of its addresses took the page. */
  claimed: { body: "brandClaimedNotice", subject: "brandClaimedNoticeSubject" },
  granted: { body: "brandClaimGranted", subject: "brandClaimGrantedSubject" },
  kept: { body: "brandClaimKept", subject: "brandClaimKeptSubject" },
  /** To someone whose page went to the person who proved the website is theirs. */
  lost: { body: "brandClaimLost", subject: "brandClaimLostSubject" },
  /** To a team whose page went to someone else by mistake. */
  returned: { body: "brandClaimReturned", subject: "brandClaimReturnedSubject" },
} as const;

/** `language` is the page's own: these reach people who may never have chosen one on Zoonk. */
export async function sendBrandClaimNews({
  company,
  domain,
  email = "",
  language,
  news,
  planEnded = false,
  to,
  url,
}: {
  company: string;
  domain: string;
  /** The address that took the page, for `claimed`. */
  email?: string;
  language: string;
  news: keyof typeof NEWS;
  /** For `lost`: the plan they paid for ended with it. */
  planEnded?: boolean;
  to: string;
  url: string;
}): Promise<void> {
  const t = await getTranslation(language);
  const values = { company, domain, email };
  const body = escapeHtml(fill(t[NEWS[news].body], values));

  const plan = planEnded
    ? `<p style="margin:0 0 20px">${escapeHtml(t.brandClaimLostPlan)}</p>`
    : "";

  const open = `<p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE}">${escapeHtml(t.brandClaimOpen)}</a></p>`;

  await send({
    html: `<p style="margin:0 0 20px">${body}</p>${plan}${open}${quiet(t.brandClaimQuestions)}`,
    subject: fill(t[NEWS[news].subject], values),
    to,
  });
}
