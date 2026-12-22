import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { EnterLink } from "@zoonk/ui/components/enter-button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { getResumedLoginHref, readRedirectTo } from "../../../_utils/auth-redirect";
import { getCompanyFrame } from "../../../_utils/company-frame";
import { getReturnAppUrl } from "../../../_utils/return-app";

type Props = PageProps<"/auth/[locale]/login/failed">;

async function FailedLogin({ searchParams }: Pick<Props, "searchParams">) {
  const [t, locale, params, frame] = await Promise.all([
    getExtracted(),
    getAuthPageLocale(),
    searchParams,
    getCompanyFrame(searchParams),
  ]);

  const redirectTo = readRedirectTo(params.redirectTo);

  return (
    <AuthFrame {...frame} appUrl={getReturnAppUrl(redirectTo)}>
      <AuthHeader>
        <AuthTitle>
          {t({
            description:
              "Title when logging in broke on our side, after the person did their part.",
            message: "We couldn’t log you in",
          })}
        </AuthTitle>
        <AuthDescription>
          {t({
            description:
              "Under “We couldn’t log you in”. What the person did before logging in, such as their plan, is still there.",
            message: "Something went wrong on our side. Nothing you did is lost.",
          })}
        </AuthDescription>
      </AuthHeader>
      <EnterLink
        className="w-full"
        href={getResumedLoginHref({ locale, redirectTo })}
        link={DocumentLink}
        size="lg"
      >
        {t("Try again")}
      </EnterLink>
    </AuthFrame>
  );
}

/** Their code was right, so trying again goes on from there without asking for another. */
export default function FailedLoginPage({ searchParams }: Props) {
  return (
    <Suspense>
      <FailedLogin searchParams={searchParams} />
    </Suspense>
  );
}
