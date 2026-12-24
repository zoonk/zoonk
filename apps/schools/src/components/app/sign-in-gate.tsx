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

/** Where nothing around it is a page yet, it takes a page's own room. */
const PAGE_ROOM_CLASS =
  "[&:not([data-slot=page]_*)]:px-(--page-gutter) [&:not([data-slot=page]_*)]:pt-20";

/** In place of what only signed-in people see; it comes back to `next`. */
export async function SignInGate({
  isStudents = false,
  next,
}: {
  /** Only students have this page, so their way in comes first. */
  isStudents?: boolean;
  next: AppHref;
}) {
  const [t, locale, isShared, isGone] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    hasDeviceClasses(),
    isStudentsSchoolGone(),
  ]);

  if (isGone) {
    return (
      <HandUp className={PAGE_ROOM_CLASS}>
        {t("Your school isn’t using Zoonk right now. Ask your teacher.")}
      </HandUp>
    );
  }

  const isStudentFirst = isStudents || isShared;

  return (
    <Empty className={PAGE_ROOM_CLASS}>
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
        {isStudentFirst && (
          <LearnLink className={buttonVariants()} href="/student">
            {t("I’m a student")}
          </LearnLink>
        )}
        <PendingLink
          className={buttonVariants({ variant: isStudentFirst ? "outline" : "default" })}
          href={getLoginPath({ locale, next })}
          icon={<LogInIcon aria-hidden="true" />}
        >
          {t("Log in")}
        </PendingLink>
        {!isStudentFirst && (
          <LearnLink className={buttonVariants({ variant: "ghost" })} href="/student">
            {t("I’m a student")}
          </LearnLink>
        )}
      </EmptyContent>
    </Empty>
  );
}
