import { AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { Setup, SetupFormSkeleton } from "@/components/setup";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { suggestCurrentUsername } from "@zoonk/core/users/current-user";
import { getSession } from "@zoonk/core/users/get-session";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCallbackHref, getLoginHref, readRedirectTo } from "../../_utils/auth-redirect";
import { type CompanyFrame } from "../../_utils/company-frame";
import { getWayBack } from "../../_utils/return-app";
import { SetupProfileForm } from "./setup-form";

async function SetupProfile({
  asksUsername,
  isSchool,
  locale,
  redirectTo,
}: {
  asksUsername: boolean;
  isSchool: boolean;
  locale: SupportedLocale;
  redirectTo: Promise<string | null>;
}) {
  const [returnTo, session] = await Promise.all([redirectTo, getSession()]);

  if (!session) {
    redirect(getLoginHref({ locale, redirectTo: returnTo }));
  }

  if (session.user.name && (isSchool || session.user.username)) {
    redirect(getCallbackHref(returnTo));
  }

  return (
    <SetupProfileForm
      defaultName={session.user.name}
      redirectTo={returnTo}
      suggestedUsername={asksUsername ? await suggestCurrentUsername() : null}
    />
  );
}

/**
 * Prerendered for each language, and made for the company when its site sent the person, where the
 * username's addresses would mean nothing yet, so it's given without asking. At a school nobody gets one.
 */
export async function SetupScreen({
  frame,
  isSchool = false,
  searchParams,
}: Pick<PageProps<"/auth/[locale]/setup">, "searchParams"> & {
  frame?: CompanyFrame;
  isSchool?: boolean;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAuthPageLocale()]);
  const asksUsername = !frame && !isSchool;
  const redirectTo = searchParams.then((params) => readRedirectTo(params.redirectTo));

  return (
    <AuthFrame {...frame} appUrl={redirectTo.then(getWayBack)}>
      <Setup>
        <AuthHeader>
          <AuthTitle>{t("What should we call you?")}</AuthTitle>
        </AuthHeader>

        <Suspense fallback={<SetupFormSkeleton asksUsername={asksUsername} />}>
          <SetupProfile
            asksUsername={asksUsername}
            isSchool={isSchool}
            locale={locale}
            redirectTo={redirectTo}
          />
        </Suspense>
      </Setup>
    </AuthFrame>
  );
}

export async function getSetupMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Create your profile") };
}
