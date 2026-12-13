import { MainDocumentLink } from "@/components/main-document-link";
import { ColumnScreen } from "@/components/public/column-screen";
import { getAppLocale } from "@/i18n/locale";
import { getLoginPath } from "@/lib/auth/login-href";
import { getSession } from "@zoonk/core/users/get-session";
import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ArrowRightIcon, UserRoundIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { CliLoginForm } from "./cli-login-form";
import { LOGIN_COMMAND } from "./login-command";

type Props = PageProps<"/[lang]/device">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { robots: { follow: false, index: false }, title: t("Log in to the Zoonk CLI") };
}

async function LoginHeader({
  account,
  code,
  email,
}: {
  account: React.ReactNode;
  code?: string;
  email?: React.ReactNode;
}) {
  const t = await getExtracted();

  return (
    <header className="@container flex flex-col items-center gap-5">
      <div className="flex max-w-full items-center gap-3 @max-xs:flex-col">
        <div
          aria-hidden="true"
          className="bg-foreground text-background flex min-h-16 max-w-full shrink-0 flex-col justify-center rounded-xl px-3 py-2.5 font-mono text-xs leading-relaxed wrap-anywhere @xs:max-w-40"
        >
          <span>{`$ ${LOGIN_COMMAND}`}</span>
          {code && <span className="opacity-60">{code}</span>}
        </div>
        <ArrowRightIcon
          aria-hidden="true"
          className="text-muted-foreground size-5 shrink-0 @max-xs:rotate-90"
        />
        <div className="flex max-w-full min-w-0 flex-col items-center gap-1 text-sm">
          <span aria-hidden="true" className="size-12 shrink-0">
            {account}
          </span>
          {email}
        </div>
      </div>
      <h1 className="text-title">{t("Log in to the Zoonk CLI")}</h1>
    </header>
  );
}

function CliLoginSkeleton() {
  return (
    <>
      <LoginHeader
        account={<Skeleton className="size-full rounded-full" />}
        email={<Skeleton className="h-5 w-32 max-w-full" />}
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

  const [{ user_code: userCodeParam }, session, locale] = await Promise.all([
    searchParams,
    getSession(),
    getAppLocale(),
  ]);

  const userCode = typeof userCodeParam === "string" ? userCodeParam : undefined;

  if (!session || session.user.isAnonymous) {
    const login = getLoginPath({
      locale,
      next: userCode ? { pathname: "/device", query: { user_code: userCode } } : "/device",
    });

    return (
      <>
        <LoginHeader
          account={
            <UserRoundIcon className="bg-muted text-muted-foreground size-full rounded-full p-3" />
          }
          code={userCode}
        />
        <p className="text-muted-foreground flex-1 text-center">
          {t("Log in with your Zoonk staff account first. You'll come back here to approve it.")}
        </p>
        <BottomBar>
          <BottomBarActions>
            <MainDocumentLink href={login}>{t("Log in")}</MainDocumentLink>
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
      <CliLoginForm email={email} userCode={userCode} />
    </>
  );
}

/** Where `pnpm zoonk login` sends staff to approve the login it started; the provider names this page. */
export default function CliLoginPage({ searchParams }: Props) {
  return (
    <ColumnScreen className="gap-8 [--page-gutter:16px]">
      <Suspense fallback={<CliLoginSkeleton />}>
        <CliLoginBody searchParams={searchParams} />
      </Suspense>
    </ColumnScreen>
  );
}
