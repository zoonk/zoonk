import { ColumnScreen } from "@/components/public/column-screen";
import { type CliLoginAccess } from "@zoonk/core/staff/decide-cli-login";
import { getSession } from "@zoonk/core/users/get-session";
import { LearnerDocumentLink } from "@zoonk/learner-web/components/learner-document-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ArrowRightIcon, UserRoundIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { CliLoginForm } from "./cli-login-form";
import { LOGIN_COMMANDS } from "./login-command";

type Props = PageProps<"/[lang]/device">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { robots: { follow: false, index: false }, title: t("Log in to the Zoonk CLI") };
}

/** The terminal that asked, an arrow, the account it asks for: the code in both is what to match. */
function LoginDiagram({
  access,
  account,
  code,
}: {
  access: CliLoginAccess;
  account: React.ReactNode;
  code?: string;
}) {
  return (
    <div aria-hidden="true" className="flex items-center gap-4 @max-[17rem]:flex-col">
      <div className="bg-foreground text-background flex min-h-16 flex-col justify-center rounded-xl px-4 py-2.5 font-mono text-xs leading-relaxed">
        <span>{`$ ${LOGIN_COMMANDS[access]}`}</span>
        {code && <span className="opacity-60">{code}</span>}
      </div>
      <ArrowRightIcon className="text-muted-foreground size-5 shrink-0 @max-[17rem]:rotate-90" />
      <span className="size-16 shrink-0">{account}</span>
    </div>
  );
}

async function LoginHeader({
  access,
  account,
  code,
  email,
}: {
  access: CliLoginAccess;
  account: React.ReactNode;
  code?: string;
  email?: React.ReactNode;
}) {
  const t = await getExtracted();

  return (
    <header className="@container flex flex-col items-center gap-5 text-center">
      <LoginDiagram access={access} account={account} code={code} />
      <div className="flex flex-col gap-2">
        <h1 className="text-title">{t("Log in to the Zoonk CLI")}</h1>
        {email}
      </div>
    </header>
  );
}

function CliLoginSkeleton() {
  return (
    <>
      <LoginHeader
        access="companies"
        account={<Skeleton className="size-full rounded-full" />}
        email={<Skeleton className="mx-auto h-5 w-56 max-w-full" />}
      />
      <Skeleton className="mx-auto h-16 w-72 max-w-full rounded-xl" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-full" />
      </div>
    </>
  );
}

function AccountAvatar({ image, name }: { image?: string | null; name: string }) {
  return (
    <Avatar className="size-full text-2xl">
      <AvatarImage src={image || undefined} />
      <AvatarFallback>{name[0]?.toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

async function CliLoginBody({ searchParams }: Pick<Props, "searchParams">) {
  const t = await getExtracted();

  const [{ access: accessParam, user_code: userCodeParam }, session, locale] = await Promise.all([
    searchParams,
    getSession(),
    getAppLocale(),
  ]);

  // Only what the page describes: a login that asks for something else isn’t approved here.
  const access = accessParam === "staff" ? "staff" : "companies";
  const userCode = typeof userCodeParam === "string" ? userCodeParam : undefined;

  if (!session || session.user.isAnonymous) {
    const login = getLoginPath({
      locale,
      next: {
        pathname: "/device",
        query: { ...(access === "staff" && { access }), ...(userCode && { user_code: userCode }) },
      },
    });

    return (
      <>
        <LoginHeader
          access={access}
          account={
            <UserRoundIcon className="bg-muted text-muted-foreground size-full rounded-full p-4" />
          }
          code={userCode}
        />
        <p className="text-muted-foreground flex-1 lg:text-center">
          {t("Log in first. You’ll come back here to approve it.")}
        </p>
        <BottomBar>
          <BottomBarActions>
            <LearnerDocumentLink href={login}>{t("Log in")}</LearnerDocumentLink>
          </BottomBarActions>
        </BottomBar>
      </>
    );
  }

  const { email, image, name } = session.user;
  const at = email.lastIndexOf("@");

  return (
    <>
      <LoginHeader
        access={access}
        account={<AccountAvatar image={image} name={name || email} />}
        code={userCode}
        email={
          <p className="wrap-anywhere">
            {email.slice(0, at)}
            <wbr />
            {email.slice(at)}
          </p>
        }
      />
      <CliLoginForm access={access} email={email} userCode={userCode} />
    </>
  );
}

/** Where a command line sends its person to approve the login it started; the provider names this page. */
export default function CliLoginPage({ searchParams }: Props) {
  return (
    <ColumnScreen className="gap-8 [--page-gutter:16px]">
      <Suspense fallback={<CliLoginSkeleton />}>
        <CliLoginBody searchParams={searchParams} />
      </Suspense>
    </ColumnScreen>
  );
}
