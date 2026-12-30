import "@/app/utilities.css";
import { AccountActions, AccountContent, AccountFrame } from "@/components/account/account-frame";
import { getCancelHref } from "@/lib/brands/site-return";
import { getSiteConsent } from "@zoonk/core/brands/sites/consent";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { UseAnotherAccount } from "@zoonk/learner-web/components/use-another-account";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link, getPathname } from "@zoonk/learner-web/i18n/navigation";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { DecisionHeading } from "@zoonk/ui/components/decision-heading";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { OPENS_PAGE_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { BriefcaseIcon, ChartNoAxesColumnIcon, MailIcon, MessageCircleIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/continue">;

export const metadata = { robots: { follow: false, index: false } };

type SiteConsent = NonNullable<Awaited<ReturnType<typeof getSiteConsent>>>;

/** Zoonk.com is on another account than the company's site, and only that one may answer. */
async function OtherAccount({
  action,
  cancelHref,
  company,
  user,
}: Pick<Extract<SiteConsent, { status: "otherAccount" }>, "company" | "user"> & {
  action: string;
  cancelHref: string;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const loginHref = getPathname({ href: { pathname: "/login", query: { next: action } }, locale });

  return (
    <AccountFrame person={{ image: user.image, name: user.name || user.email }}>
      <AccountContent>
        <DecisionHeading
          mark={<CompanyMark className="size-14" {...company} />}
          title={t("Log in with the account you use at {brand}", { brand: company.name })}
        >
          <p>{t("You’re logged in to Zoonk as {email}.", { email: user.email })}</p>
        </DecisionHeading>
      </AccountContent>
      <AccountActions>
        <a className={QUIET_ACTION_LINK_CLASS} href={cancelHref}>
          {t("Cancel")}
        </a>
        <UseAnotherAccount loginHref={loginHref} onlyHere />
      </AccountActions>
    </AccountFrame>
  );
}

async function Notice({ searchParams }: Pick<Props, "searchParams">) {
  const [t, query, locale] = await Promise.all([getExtracted(), searchParams, getAppLocale()]);
  const params = new URLSearchParams();

  for (const [name, value] of Object.entries(query)) {
    if (typeof value === "string") {
      params.set(name, value);
    }
  }

  const consent = await getSiteConsent(params.get("host") ?? "", params.get("user"));

  if (!consent) {
    return (
      <NotFoundPage>
        <main className="mx-auto max-w-sm py-16">{t("Page not found")}</main>
      </NotFoundPage>
    );
  }

  const action = `/api/site-login?${params.toString()}` as const;

  const cancelHref = getCancelHref({ hostname: params.get("host") ?? "", locale, params });

  if (consent.status === "otherAccount") {
    return <OtherAccount action={action} cancelHref={cancelHref} {...consent} />;
  }

  if (consent.status === "login" || consent.consented || !consent.site.subscribed) {
    redirect(action);
  }

  const { isHiring, site, user } = consent;
  const brand = site.name;
  // An account just made with an emailed code has no name yet.
  const [name] = user.name.trim().split(" ");
  const shown = { image: user.image, name: name ? user.name : user.email };
  const username = user.username && `@${user.username}`;
  // The company sees the picture too, so without a name to sit beside, it goes with the email.
  const onlyPicture = !name && !username && user.image;

  const rows = [
    {
      detail: name && username,
      label: name ? user.name : username,
      mark: <PersonAvatar person={shown} />,
    },
    { label: user.email, mark: onlyPicture ? <PersonAvatar person={shown} /> : <MailIcon /> },
    {
      label: t({
        description:
          "In the list of what a company sees about someone: what they asked for help with on its page.",
        message: "What you ask {brand} for",
        values: { brand },
      }),
      mark: <MessageCircleIcon />,
    },
    {
      label: isHiring
        ? t({
            description:
              "In the list of what a company sees about someone: which of its jobs they're getting ready for.",
            message: "The jobs you prepare for",
          })
        : null,
      mark: <BriefcaseIcon />,
    },
    { label: t("Your progress here"), mark: <ChartNoAxesColumnIcon /> },
  ].filter((row) => row.label);

  return (
    <AccountFrame person={shown}>
      <AccountContent>
        <DecisionHeading
          mark={
            <CompanyMark className="size-14" color={site.color} logo={site.logo} name={brand} />
          }
          title={
            name
              ? t("Continue to {brand} as {name}", { brand, name })
              : t("Continue to {brand}", { brand })
          }
        >
          {site.website && <p className="text-muted-foreground text-base">{site.website}</p>}
        </DecisionHeading>
        <section className="flex flex-col gap-3 text-sm">
          <h2 className="font-semibold">{t("What {brand} sees", { brand })}</h2>
          <ul className="divide-y">
            {rows.map(({ detail, label, mark }) => (
              <li className="flex min-h-11 items-center gap-3 py-2 wrap-anywhere" key={label}>
                <span
                  aria-hidden="true"
                  className="text-muted-foreground flex size-6 shrink-0 items-center justify-center [&>svg]:size-4"
                >
                  {mark}
                </span>
                {label}
                {detail && <span className="text-muted-foreground ms-auto text-xs">{detail}</span>}
              </li>
            ))}
          </ul>
        </section>
        <p className="text-sm">
          {t("{brand} can email you.", { brand })}{" "}
          <Link className="soft-link font-medium" href="/privacy#companies">
            {t("Privacy")}
          </Link>
        </p>
      </AccountContent>
      <form {...{ [OPENS_PAGE_ATTRIBUTE]: "" }} action={action} className="contents" method="post">
        <input name="userId" type="hidden" value={user.id} />
        <input name="organizationId" type="hidden" value={site.organizationId} />
        <AccountActions>
          <a className={QUIET_ACTION_LINK_CLASS} href={cancelHref}>
            {t("Cancel")}
          </a>
          <EnterButton enter="off" type="submit">
            {t("Continue")}
          </EnterButton>
        </AccountActions>
      </form>
    </AccountFrame>
  );
}

export default function ContinuePage({ searchParams }: Props) {
  return (
    <Suspense>
      <Notice searchParams={searchParams} />
    </Suspense>
  );
}
