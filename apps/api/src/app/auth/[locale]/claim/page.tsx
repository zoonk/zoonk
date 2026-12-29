import { OTPCodeSkeleton, OTPDescriptionSkeleton } from "@/components/otp";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { getClaimCodeEmail } from "@zoonk/core/brands/pages/claim-sign-in";
import { SETUP_STEPS } from "@zoonk/core/brands/pages/setup-steps";
import { BackLink } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { StepDots } from "@zoonk/ui/components/step-dots";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata, type Viewport } from "next";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getLoginHref, getReturnPageUrl, readRedirectTo } from "../../_utils/auth-redirect";
import { CodeSentTo } from "../otp/otp-screen";
import { ClaimCodeForm } from "./claim-code-form";

type Props = PageProps<"/auth/[locale]/claim">;

/** The on-screen keyboard shrinks the page, so the bar stays over it, as on the company's own site. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Check your email") };
}

async function readRequest(searchParams: Props["searchParams"]) {
  const { code, redirectTo } = await searchParams;
  const id = typeof code === "string" && isUuid(code) ? code : null;

  return { email: id && (await getClaimCodeEmail(id)), id, redirectTo: readRedirectTo(redirectTo) };
}

type ClaimRequest = Awaited<ReturnType<typeof readRequest>>;

/** The company's page, as they had filled it in. */
function getBackHref({
  locale,
  redirectTo,
}: {
  locale: SupportedLocale;
  redirectTo: string | null;
}) {
  return getReturnPageUrl(redirectTo) ?? getLoginHref({ locale, redirectTo });
}

type StepProps = { locale: SupportedLocale; request: Promise<ClaimRequest> };

async function BackToClaim({ locale, request }: StepProps) {
  const [t, { redirectTo }] = await Promise.all([getExtracted(), request]);

  return (
    <BackLink aria-label={t("Back")} href={getBackHref({ locale, redirectTo })}>
      {t("Back")}
    </BackLink>
  );
}

async function ClaimCode({
  locale,
  request,
  screen,
}: StepProps & Pick<React.ComponentProps<typeof ClaimCodeForm>, "screen">) {
  const { email, id, redirectTo } = await request;
  const backHref = getBackHref({ locale, redirectTo });

  if (!id || !email) {
    redirect(backHref);
  }

  return <ClaimCodeForm backHref={backHref} id={id} redirectTo={redirectTo} screen={screen} />;
}

/**
 * Where someone with no account enters the code that proves they're from a company, and signs in with
 * it. It's one of the steps on the company's own site, so it's drawn as they are.
 */
export default async function ClaimCodePage({ searchParams }: Props) {
  const [t, locale] = await Promise.all([getExtracted(), getAuthPageLocale()]);
  const request = readRequest(searchParams);
  const current = SETUP_STEPS.indexOf("owner");
  const total = SETUP_STEPS.length;

  const screen = {
    line: (
      <Suspense fallback={<OTPDescriptionSkeleton />}>
        <CodeSentTo email={request.then(({ email }) => email)} />
      </Suspense>
    ),
    mark: (
      <Suspense fallback={null}>
        <BackToClaim locale={locale} request={request} />
      </Suspense>
    ),
    middle: (
      <StepDots
        className="w-full"
        current={current}
        label={t("Step {current, number} of {total, number}", { current: current + 1, total })}
        total={total}
      />
    ),
    title: t("Check your email"),
  };

  return (
    <Suspense
      fallback={
        <StepScreen
          {...screen}
          actions={<Skeleton className="h-11 grow rounded-lg lg:w-36 lg:grow-0" />}
        >
          <OTPCodeSkeleton />
        </StepScreen>
      }
    >
      <ClaimCode locale={locale} request={request} screen={screen} />
    </Suspense>
  );
}
