import "@/app/utilities.css";
import { getSiteConsent } from "@zoonk/core/brands/sites/consent";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { OPENS_PAGE_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { ChartNoAxesColumnIcon, MailIcon, MessageCircleIcon, UserRoundIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/continue">;

export const metadata = { robots: { follow: false, index: false } };

async function Notice({ searchParams }: Pick<Props, "searchParams">) {
  const [t, query] = await Promise.all([getExtracted(), searchParams]);
  const params = new URLSearchParams();

  for (const [name, value] of Object.entries(query)) {
    if (typeof value === "string") {
      params.set(name, value);
    }
  }

  const consent = await getSiteConsent(params.get("host") ?? "");

  if (!consent) {
    return (
      <NotFoundPage>
        <main className="mx-auto max-w-sm py-16">{t("Page not found")}</main>
      </NotFoundPage>
    );
  }

  const action = `/api/site-login?${params.toString()}` as const;

  if (consent.status === "login" || consent.consented || !consent.site.subscribed) {
    redirect(action);
  }

  const { site, user } = consent;
  const brand = site.name;
  const name = user.name.split(" ")[0] || user.name;

  const rows = [
    { detail: user.username && `@${user.username}`, icon: UserRoundIcon, label: user.name },
    { icon: MailIcon, label: user.email },
    { icon: MessageCircleIcon, label: t("Your questions here") },
    { icon: ChartNoAxesColumnIcon, label: t("Your progress here") },
  ];

  return (
    <div className="flex min-h-dvh flex-col p-5">
      <header className="flex items-center justify-between">
        <ZoonkLogo className="size-7" />
        <Avatar>
          <AvatarFallback>{user.name[0]}</AvatarFallback>
        </Avatar>
      </header>
      <main className="mx-auto my-auto flex w-full max-w-sm flex-col gap-7 py-10">
        <Avatar className="size-14 rounded-xl after:rounded-xl">
          <AvatarImage alt="" className="rounded-xl" src={site.logo ?? undefined} />
          <AvatarFallback
            className="rounded-xl text-xl"
            style={{ backgroundColor: site.color ?? undefined }}
          >
            {brand[0]}
          </AvatarFallback>
        </Avatar>
        <h1 className="text-title text-balance wrap-anywhere">
          {t("Continue to {brand} as {name}", { brand, name })}
        </h1>
        <section className="flex flex-col gap-3 text-sm">
          <h2 className="font-semibold">{t("What {brand} sees", { brand })}</h2>
          <ul className="divide-y">
            {rows.map(({ icon: Icon, label, detail }) => (
              <li className="flex min-h-11 items-center gap-3 py-2 wrap-anywhere" key={label}>
                <Icon aria-hidden className="text-muted-foreground size-4 shrink-0" />
                {label}
                {detail && <span className="text-muted-foreground ms-auto text-xs">{detail}</span>}
              </li>
            ))}
          </ul>
        </section>
        <p className="text-sm">{t("{brand} can email you. Adults only.", { brand })}</p>
        <form
          {...{ [OPENS_PAGE_ATTRIBUTE]: "" }}
          action={action}
          className="flex flex-col gap-2"
          method="post"
        >
          <input name="userId" type="hidden" value={user.id} />
          <input name="organizationId" type="hidden" value={site.organizationId} />
          <Button size="lg" type="submit">
            {t("Continue")}
          </Button>
          <Link className={buttonVariants({ size: "lg", variant: "ghost" })} href="/">
            {t("Cancel")}
          </Link>
        </form>
      </main>
    </div>
  );
}

export default function ContinuePage({ searchParams }: Props) {
  return (
    <Suspense>
      <Notice searchParams={searchParams} />
    </Suspense>
  );
}
