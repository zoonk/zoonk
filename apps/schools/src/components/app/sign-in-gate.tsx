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

/** In place of what only signed-in people see; it comes back to `next`. */
export async function SignInGate({ next }: { next: AppHref }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LockIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Log in to continue")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <PendingLink
          className={buttonVariants()}
          href={getLoginPath({ locale, next })}
          icon={<LogInIcon aria-hidden="true" />}
        >
          {t("Log in")}
        </PendingLink>
      </EmptyContent>
    </Empty>
  );
}
