import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type AppHref, getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { LockIcon, LogInIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The whole page, in place of what only signed-in people see; it comes back to `next`. */
export async function SignInGate({ next }: { next: AppHref }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center p-5">
      <Empty className="flex-none">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LockIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h1>{t("Log in to continue")}</h1>
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <PendingLink
            className={buttonVariants({ size: "lg" })}
            href={getLoginPath({ locale, next })}
            icon={<LogInIcon aria-hidden="true" />}
          >
            {t("Log in")}
          </PendingLink>
        </EmptyContent>
      </Empty>
    </main>
  );
}
