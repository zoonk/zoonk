import { AsyncLocalStorage } from "node:async_hooks";
export const sampleMailbox = new AsyncLocalStorage<Map<string, string>>();
import { sendEmail } from "@zoonk/mailer";
import { reportFailure } from "@zoonk/utils/logger";
import { type EmailOTPOptions } from "better-auth/plugins";
import { after } from "next/server.js";
import { EMAIL_MONO_FONT, EMAIL_MUTED_COLOR, EMAIL_TEXT_STYLE } from "../email-style";
import { getRequestTranslation } from "../translations/get-translations";

export const sendVerificationOTP: EmailOTPOptions["sendVerificationOTP"] = async (
  { email, otp },
  _request,
) => {
  const mailbox = sampleMailbox.getStore();
  if (process.env.VERCEL_ENV === "preview" && mailbox && email.endsWith("@zoonk.test")) {
    mailbox.set(email, otp);
    return;
  }
  const t = await getRequestTranslation();

  const subject = t.otpSubject.replace("{code}", otp);

  const htmlBody = `<div style="${EMAIL_TEXT_STYLE}"><p style="margin:0 0 6px;color:${EMAIL_MUTED_COLOR}">${t.otpIntro}</p><p style="margin:0 0 20px;font-family:${EMAIL_MONO_FONT};font-size:36px;line-height:1.1;font-weight:600;letter-spacing:0.08em">${otp}</p><p style="margin:0 0 24px">${t.otpExpiry}</p><p style="margin:0;font-size:12px;color:${EMAIL_MUTED_COLOR}">${t.otpDisclaimer}</p></div>`;

  after(async () => {
    const { error } = await sendEmail({ htmlBody, subject, to: email });

    if (error) {
      reportFailure("Sign-in code email failed", { error });
    }
  });
};
