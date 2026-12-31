import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { Login, LoginDivider, LoginFooter, LoginSocial } from "@/components/login";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { InlineScript } from "@zoonk/ui/components/inline-script";
import { getMainPageUrl } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { readRedirectTo } from "../../_utils/auth-redirect";
import { getReturnAppUrl } from "../../_utils/return-app";
import { EmailLoginForm } from "./email-login-form";
import { PasskeyLogin } from "./passkey-login";
import { SocialLogin } from "./social-login";
import { USAGE_DATA_SCRIPT } from "./usage-data-script";

function linkTo(href: string) {
  return function MainPageLink(children: ReactNode) {
    return <a href={href}>{children}</a>;
  };
}

/**
 * Prerendered for each language, and again with the expired notice for `?error=expired` (a rewrite), so
 * the CDN serves the whole form at once; only the way back streams in after it.
 */
export async function LoginScreen({
  company,
  expired,
  isJoining = false,
  searchParams,
}: {
  /** The company whose site sent the person, with how its own screen starts. */
  company?: {
    /** The website it proved is its own, since it writes its name itself. */
    domain: string | null;
    logo: ReactNode;
    name: string;
    notice: ReactNode;
    title: string;
  };
  expired: boolean;
  /** They came by the link their company sent. */
  isJoining?: boolean;
  searchParams: Promise<{ redirectTo?: string | string[] }>;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAuthPageLocale()]);
  const appUrl = searchParams.then((params) => getReturnAppUrl(readRedirectTo(params.redirectTo)));

  return (
    <AuthFrame appName={company?.name} appUrl={appUrl} logo={company?.logo}>
      <InlineScript script={USAGE_DATA_SCRIPT} />

      <Login>
        <AuthHeader>
          {company && (
            <AuthDescription className="mb-2 wrap-anywhere">
              <span className="text-foreground font-medium">{company.name}</span>
              {company.domain && <span className="block">{company.domain}</span>}
            </AuthDescription>
          )}
          <AuthTitle>{company?.title ?? t("Log in or create an account")}</AuthTitle>
          {company?.notice}

          {isJoining && (
            <AuthDescription>
              {t({
                description:
                  "On the login of somebody who opened the link their company sent, and may have no email from work.",
                message: "Your own email is fine, or your phone’s Google or Apple account.",
              })}
            </AuthDescription>
          )}

          {expired && (
            <AuthDescription className="text-destructive-text" role="status">
              {t("Logging in took too long. Try again.")}
            </AuthDescription>
          )}
        </AuthHeader>

        <LoginSocial>
          <SocialLogin />
          <PasskeyLogin />
        </LoginSocial>

        <LoginDivider>{t("Or")}</LoginDivider>

        <EmailLoginForm locale={locale} />

        <LoginFooter>
          {t.rich(
            "By continuing, you agree to our <terms>Terms of Service</terms> and <privacy>Privacy Policy</privacy>.",
            {
              privacy: linkTo(getMainPageUrl({ locale, path: "/privacy" })),
              terms: linkTo(getMainPageUrl({ locale, path: "/terms" })),
            },
          )}
        </LoginFooter>
      </Login>
    </AuthFrame>
  );
}
