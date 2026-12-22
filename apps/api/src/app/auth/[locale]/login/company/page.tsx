import { AuthDescription } from "@/components/auth-form";
import { getSignInCompany } from "@zoonk/core/brands/sites/sign-in-company";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { readRedirectTo } from "../../../_utils/auth-redirect";
import { LoginScreen } from "../login-screen";

type Props = PageProps<"/auth/[locale]/login/company">;

/**
 * Signing in from a company's site: its mark, and what it gets to know, before anyone gives an
 * email. What comes back to Zoonk itself, or to a company nobody claimed, is Zoonk's own screen.
 */
async function CompanyLogin({ searchParams }: Pick<Props, "searchParams">) {
  const [t, query] = await Promise.all([getExtracted(), searchParams]);
  const company = await getSignInCompany(readRedirectTo(query.redirectTo));
  const expired = query.error === "expired";

  if (!company) {
    return <LoginScreen expired={expired} searchParams={searchParams} />;
  }

  const { color, domain, logo, name, savesPlan, subscribed } = company;

  return (
    <LoginScreen
      company={{
        domain,
        logo: <CompanyMark className="size-10" color={color} logo={logo} name={name} />,
        name,
        notice: subscribed && (
          <AuthDescription>
            {t({
              description:
                "Before someone signs up on a company's site, what the company gets to know. {company} is its name, like “Halden Bikes”.",
              message:
                "{company} gets your name, email, questions and progress, and can email you.",
              values: { company: name },
            })}
          </AuthDescription>
        ),
        title: savesPlan
          ? t({
              description: "Title of sign-up for someone who already has a plan and would lose it.",
              message: "Save your plan",
            })
          : t("Log in or create an account"),
      }}
      expired={expired}
      searchParams={searchParams}
    />
  );
}

export default function CompanyLoginPage({ searchParams }: Props) {
  return (
    <Suspense>
      <CompanyLogin searchParams={searchParams} />
    </Suspense>
  );
}
