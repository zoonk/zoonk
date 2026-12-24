import { HandUp } from "@/components/enter/hand-up";
import { hasDeviceClasses } from "@/lib/device-classes";
import { isStudentsSchoolGone } from "@zoonk/core/schools/access/reader";
import { LearnLink } from "@zoonk/learn/learn-link";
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
  const [t, locale, isShared, isGone] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    hasDeviceClasses(),
    isStudentsSchoolGone(),
  ]);

  if (isGone) {
    return <HandUp>{t("Your school isn’t using Zoonk right now. Ask your teacher.")}</HandUp>;
  }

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
        {/* A device a class shares opens on their numbers, never on an adult's login. */}
        {isShared && (
          <LearnLink className={buttonVariants()} href="/student">
            {t("I’m a student")}
          </LearnLink>
        )}
        <PendingLink
          className={buttonVariants({ variant: isShared ? "outline" : "default" })}
          href={getLoginPath({ locale, next })}
          icon={<LogInIcon aria-hidden="true" />}
        >
          {t("Log in")}
        </PendingLink>
        {!isShared && (
          <LearnLink className={buttonVariants({ variant: "ghost" })} href="/student">
            {t("I’m a student")}
          </LearnLink>
        )}
      </EmptyContent>
    </Empty>
  );
}
