import { AuthBar } from "@/components/auth-bar";
import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { OpenZoonkScreen } from "@/components/open-zoonk-screen";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { CONNECT_PATH } from "@zoonk/auth/brand-access-contract";
import { getConnectRequest } from "@zoonk/core/brands/connections/connect-tool";
import { AIToolIcon, findAIToolKind } from "@zoonk/ui/components/ai-tool-icon";
import { DecisionHeadingSkeleton } from "@zoonk/ui/components/decision-heading";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { QuietAction } from "@zoonk/ui/components/quiet-action";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { API_URL, BRANDS_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getLoginHref } from "../../_utils/auth-redirect";
import { ConnectForm } from "./connect-form";

type ConnectPageProps = PageProps<"/auth/[locale]/connect">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Connect your AI tool") };
}

/** The provider signed the query as it wrote it, so it goes back whole. */
async function readOAuthQuery(searchParams: ConnectPageProps["searchParams"]): Promise<string> {
  const pairs = Object.entries(await searchParams).flatMap(([name, value]) =>
    [value ?? []].flat().map((text) => [name, text]),
  );

  return new URLSearchParams(pairs).toString();
}

function TopRow({ children }: { children?: React.ReactNode }) {
  return (
    <div className="absolute inset-x-0 top-0 flex items-center justify-between px-(--page-gutter) pt-5">
      <ZoonkLogo className="size-7" />
      {children}
    </div>
  );
}

function ConnectSkeleton() {
  return (
    <>
      <TopRow />
      <div className="my-auto flex w-full max-w-sm flex-col gap-7 pb-10">
        <DecisionHeadingSkeleton className="w-64" mark={<Skeleton className="h-10 w-40" />}>
          <Skeleton className="h-20 w-full" />
        </DecisionHeadingSkeleton>
      </div>
      <AuthBar>
        {/* Holds Cancel's line, so nothing moves when the buttons arrive. */}
        <QuietAction className="invisible" />
        <Skeleton className="h-11 w-full rounded-lg lg:w-40" />
      </AuthBar>
    </>
  );
}

async function ToolMark({ addresses, name }: { addresses: string[]; name: string }) {
  return (
    <div className="flex items-center gap-3">
      <AIToolIcon className="size-6" kind={findAIToolKind(addresses)} />
      <div className="flex min-w-0 flex-col text-sm">
        <span className="font-medium wrap-anywhere">{name}</span>
        <span className="text-muted-foreground wrap-anywhere">{addresses.join(" · ")}</span>
      </div>
    </div>
  );
}

async function Connect({ searchParams }: Pick<ConnectPageProps, "searchParams">) {
  const [t, locale, oauthQuery] = await Promise.all([
    getExtracted(),
    getAuthPageLocale(),
    readOAuthQuery(searchParams),
  ]);

  const request = await getConnectRequest(oauthQuery);

  if (request.status === "login") {
    const redirectTo = `${new URL(CONNECT_PATH, API_URL).toString()}?${oauthQuery}`;
    redirect(getLoginHref({ locale, redirectTo }));
  }

  if (request.status === "expired") {
    return (
      <OpenZoonkScreen
        description={t("Go back to your AI tool and connect again.")}
        title={t("That link didn’t work")}
      />
    );
  }

  const { companies, tool, user } = request;
  const [only] = companies;

  if (!only) {
    return (
      <AuthFrame appUrl={BRANDS_URL}>
        <AuthHeader>
          <AuthTitle>{t("You have no company page yet")}</AuthTitle>
          <AuthDescription>
            {t("Make one, or ask your company’s owner to invite you.")}
          </AuthDescription>
        </AuthHeader>
      </AuthFrame>
    );
  }

  return (
    <>
      <TopRow>
        <PersonAvatar person={user} size="default" />
      </TopRow>
      <ConnectForm
        companies={companies}
        mark={<ToolMark {...tool} />}
        oauthQuery={oauthQuery}
        title={
          companies.length > 1
            ? t("Which company?")
            : t("Connect to {company}?", { company: only.name })
        }
        tool={tool.name}
      />
    </>
  );
}

/** Where an AI tool sends its person: they pick the company it works for, or turn it away. */
export default function ConnectPage({ searchParams }: ConnectPageProps) {
  return (
    <Suspense fallback={<ConnectSkeleton />}>
      <Connect searchParams={searchParams} />
    </Suspense>
  );
}
