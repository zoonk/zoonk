import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { OTP, OTPDescriptionSkeleton, OTPFormSkeleton } from "@/components/otp";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getLoginHref, readRedirectTo } from "../../_utils/auth-redirect";
import { type CompanyFrame } from "../../_utils/company-frame";
import { getReturnAppUrl } from "../../_utils/return-app";
import { OTPForm } from "./otp-form";

type OTPPageProps = PageProps<"/auth/[locale]/otp">;

async function readCodeRequest(searchParams: OTPPageProps["searchParams"]) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : null;

  return { email, redirectTo: readRedirectTo(params.redirectTo) };
}

async function CodeSentTo({ email: sentTo }: { email: Promise<string | null> }) {
  const [t, email] = await Promise.all([getExtracted(), sentTo]);

  return email ? (
    <AuthDescription>
      {t.rich("Enter the code we sent to <address>{email}</address>.", {
        address: emailAddress(email),
        email,
      })}
    </AuthDescription>
  ) : null;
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

/** Where a code we emailed is entered: the address it went to, then `children`, its form. */
export async function CodeScreen({
  children,
  email,
  frame,
  redirectTo,
}: {
  children: React.ReactNode;
  email: Promise<string | null>;
  frame?: CompanyFrame;
  redirectTo: Promise<string | null>;
}) {
  const t = await getExtracted();

  return (
    <AuthFrame {...frame} appUrl={redirectTo.then(getReturnAppUrl)}>
      <OTP>
        <AuthHeader>
          <AuthTitle>{t("Check your email")}</AuthTitle>

          <Suspense fallback={<OTPDescriptionSkeleton />}>
            <CodeSentTo email={email} />
          </Suspense>
        </AuthHeader>

        <Suspense fallback={<OTPFormSkeleton />}>{children}</Suspense>
      </OTP>
    </AuthFrame>
  );
}

/** Prerendered for each language, and made for the company when its site sent the person. */
export async function OTPScreen({
  frame,
  searchParams,
}: Pick<OTPPageProps, "searchParams"> & { frame?: CompanyFrame }) {
  const locale = await getAuthPageLocale();
  const request = readCodeRequest(searchParams);

  return (
    <CodeScreen
      email={request.then(({ email }) => email)}
      frame={frame}
      redirectTo={request.then(({ redirectTo }) => redirectTo)}
    >
      <CodeForm locale={locale} searchParams={searchParams} />
    </CodeScreen>
  );
}
