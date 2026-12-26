import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { OTP, OTPDescriptionSkeleton, OTPFormSkeleton } from "@/components/otp";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getLoginHref, readRedirectTo } from "../../_utils/auth-redirect";
import { readCodeEmail } from "../../_utils/code-email";
import { type CompanyFrame } from "../../_utils/company-frame";
import { getReturnAppUrl } from "../../_utils/return-app";
import { OTPForm } from "./otp-form";

type OTPPageProps = PageProps<"/auth/[locale]/otp">;

async function readCodeRequest(searchParams: OTPPageProps["searchParams"]) {
  const params = await searchParams;
  // A code page the release before this one opened still names the email in its address.
  const earlierEmail = typeof params.email === "string" ? params.email : null;
  const email = (await readCodeEmail(params.code)) ?? earlierEmail;

  return { email, redirectTo: readRedirectTo(params.redirectTo) };
}

/** Says where the code went, once it's known. */
export async function CodeSentTo({ email: sentTo }: { email: Promise<string | null> }) {
  const [t, email] = await Promise.all([getExtracted(), sentTo]);

  return (
    email &&
    t.rich("Enter the code we sent to <address>{email}</address>.", {
      address: emailAddress(email),
      email,
    })
  );
}

/** An address that has to wrap breaks only before its "@", never at a hyphen or dot inside it. */
function emailAddress(email: string) {
  const at = email.lastIndexOf("@");

  return function EmailAddress() {
    if (at <= 0) {
      return <span className="whitespace-nowrap">{email}</span>;
    }

    return (
      <>
        <span className="whitespace-nowrap">{email.slice(0, at)}</span>
        <wbr />
        <span className="whitespace-nowrap">{email.slice(at)}</span>
      </>
    );
  };
}

async function CodeForm({
  locale,
  searchParams,
}: Pick<OTPPageProps, "searchParams"> & { locale: SupportedLocale }) {
  const { email, redirectTo } = await readCodeRequest(searchParams);
  const loginHref = getLoginHref({ locale, redirectTo });

  if (!email) {
    redirect(loginHref);
  }

  return <OTPForm email={email} loginHref={loginHref} redirectTo={redirectTo} />;
}

/** Prerendered for each language, and made for the company when its site sent the person. */
export async function OTPScreen({
  frame,
  searchParams,
}: Pick<OTPPageProps, "searchParams"> & { frame?: CompanyFrame }) {
  const [t, locale] = await Promise.all([getExtracted(), getAuthPageLocale()]);
  const request = readCodeRequest(searchParams);

  return (
    <AuthFrame {...frame} appUrl={request.then(({ redirectTo }) => getReturnAppUrl(redirectTo))}>
      <OTP>
        <AuthHeader>
          <AuthTitle>{t("Check your email")}</AuthTitle>

          <Suspense fallback={<OTPDescriptionSkeleton />}>
            <AuthDescription>
              <CodeSentTo email={request.then(({ email }) => email)} />
            </AuthDescription>
          </Suspense>
        </AuthHeader>

        <Suspense fallback={<OTPFormSkeleton />}>
          <CodeForm locale={locale} searchParams={searchParams} />
        </Suspense>
      </OTP>
    </AuthFrame>
  );
}
