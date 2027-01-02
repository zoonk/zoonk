import { HandUp } from "@/components/enter/hand-up";
import { getKindPicture } from "@/components/look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "@/components/look/school-cover";
import { hasDeviceClasses } from "@/lib/device-classes";
import { isStudentsSchoolGone } from "@zoonk/core/schools/access/reader";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type AppHref, getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { LogInIcon } from "lucide-react";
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
    <div className={PAGE_ROOM_CLASS}>
      <CoverShelf>
        <SchoolCover
          actions={
            <>
              {/* A device a class shares opens on their numbers, never on an adult's login. */}
              {isStudentFirst && (
                <LearnLink className={buttonVariants({ size: "lg" })} href="/student">
                  {t("I’m a student")}
                </LearnLink>
              )}
              <PendingLink
                className={cn(
                  buttonVariants({ size: "lg", variant: isStudentFirst ? "outline" : "default" }),
                  isStudentFirst && ON_COVER_CLASS,
                )}
                href={getLoginPath({ locale, next })}
                icon={<LogInIcon aria-hidden="true" />}
              >
                {t("Log in")}
              </PendingLink>
              {!isStudentFirst && (
                <LearnLink
                  className={cn(buttonVariants({ size: "lg", variant: "outline" }), ON_COVER_CLASS)}
                  href="/student"
                >
                  {t("I’m a student")}
                </LearnLink>
              )}
            </>
          }
          picture={getKindPicture("loginCode")}
          title={t("Log in to continue")}
        />
      </CoverShelf>
    </div>
  );
}
