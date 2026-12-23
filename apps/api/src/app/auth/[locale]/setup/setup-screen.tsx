import { AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { Setup, SetupFormSkeleton } from "@/components/setup";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { getSession } from "@zoonk/core/users/get-session";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCallbackHref, getLoginHref, readRedirectTo } from "../../_utils/auth-redirect";
import { type CompanyFrame } from "../../_utils/company-frame";
import { getReturnAppUrl } from "../../_utils/return-app";
import { SetupProfileForm } from "./setup-form";

async function SetupProfile({
  locale,
  redirectTo,
}: {
  locale: SupportedLocale;
  redirectTo: Promise<string | null>;
}) {
  const [returnTo, session] = await Promise.all([redirectTo, getSession()]);

  if (!session) {
    redirect(getLoginHref({ locale, redirectTo: returnTo }));
  }

  if (session.user.name && session.user.username) {
    redirect(getCallbackHref(returnTo));
  }

  return <SetupProfileForm defaultName={session.user.name} redirectTo={returnTo} />;
}

/** Prerendered for each language, and made for the company when its site sent the person. */
export async function SetupScreen({
  frame,
  searchParams,
}: Pick<PageProps<"/auth/[locale]/setup">, "searchParams"> & { frame?: CompanyFrame }) {
  const [t, locale] = await Promise.all([getExtracted(), getAuthPageLocale()]);
  const redirectTo = searchParams.then((params) => readRedirectTo(params.redirectTo));

  return (
    <AuthFrame {...frame} appUrl={redirectTo.then(getReturnAppUrl)}>
      <Setup>
        <AuthHeader>
          <AuthTitle>{t("What should we call you?")}</AuthTitle>
        </AuthHeader>

        <Suspense fallback={<SetupFormSkeleton />}>
          <SetupProfile locale={locale} redirectTo={redirectTo} />
        </Suspense>
      </Setup>
    </AuthFrame>
  );
}

export async function getSetupMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Create your profile") };
}
