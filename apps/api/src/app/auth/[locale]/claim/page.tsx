import { getAuthPageLocale } from "@/i18n/page-locale";
import { getClaimCodeEmail } from "@zoonk/core/brands/pages/claim-sign-in";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { getLoginHref, getReturnPageUrl, readRedirectTo } from "../../_utils/auth-redirect";
import { CodeScreen } from "../otp/otp-screen";
import { ClaimCodeForm } from "./claim-code-form";

type Props = PageProps<"/auth/[locale]/claim">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Check your email") };
}

async function readRequest(searchParams: Props["searchParams"]) {
  const { code, redirectTo } = await searchParams;
  const id = typeof code === "string" && isUuid(code) ? code : null;

  return { email: id && (await getClaimCodeEmail(id)), id, redirectTo: readRedirectTo(redirectTo) };
}

async function ClaimCode({
  locale,
  request,
}: {
  locale: SupportedLocale;
  request: ReturnType<typeof readRequest>;
}) {
  const { email, id, redirectTo } = await request;
  const backHref = getReturnPageUrl(redirectTo) ?? getLoginHref({ locale, redirectTo });

  if (!id || !email) {
    redirect(backHref);
  }

  return <ClaimCodeForm backHref={backHref} id={id} redirectTo={redirectTo} />;
}

/** Where someone with no account enters the code that proves they're from a company, and signs in with it. */
export default async function ClaimCodePage({ searchParams }: Props) {
  const locale = await getAuthPageLocale();
  const request = readRequest(searchParams);

  return (
    <CodeScreen
      email={request.then(({ email }) => email)}
      redirectTo={request.then(({ redirectTo }) => redirectTo)}
    >
      <ClaimCode locale={locale} request={request} />
    </CodeScreen>
  );
}
