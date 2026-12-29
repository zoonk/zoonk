import { escapeHtml } from "@zoonk/utils/escape-html";
import {
  emailButton,
  emailCode,
  emailNote,
  emailText,
  fillWords,
  sendStyledEmail,
} from "./email-parts";
import { getRequestTranslation, getTranslation } from "./translations/get-translations";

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

  await sendStyledEmail({
    parts: [
      emailCode(intro, code),
      `<p style="margin:0 0 24px">${escapeHtml(facts)}</p>`,
      emailNote(t.brandClaimCodeDisclaimer),
    ],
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
    intro: fillWords(words, { domain }),
    replyTo,
    subject: fillWords(t.brandClaimCodeSubject, { code, domain }),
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
    intro: fillWords(t.workEmailCodeIntro, { company }),
    replyTo,
    subject: fillWords(t.workEmailCodeSubject, { code, company }),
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

  await sendStyledEmail({
    parts: [
      emailText(fillWords(t[NEWS[news].body], values)),
      ...(planEnded ? [emailText(t.brandClaimLostPlan)] : []),
      emailButton(t.brandClaimOpen, url),
      emailNote(t.brandClaimQuestions),
    ],
    subject: fillWords(t[NEWS[news].subject], values),
    to,
  });
}
