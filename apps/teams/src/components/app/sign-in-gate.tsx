import { StepPage } from "@/components/steps/step-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type AppHref, getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { getExtracted } from "next-intl/server";

/** The whole page, in place of what only signed-in people see; it comes back to `next`. */
export async function SignInGate({
  mark,
  next,
  title,
}: {
  mark?: React.ReactNode;
  next: AppHref;
  title?: string;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <PendingLink
              className={buttonVariants({ className: "w-full lg:w-auto", size: "xl" })}
              href={getLoginPath({ locale, next })}
            >
              {t("Continue")}
            </PendingLink>
          </BottomBarActions>
        </BottomBar>
      }
      mark={mark}
      title={title ?? t("Log in to continue")}
    >
      <p className="text-muted-foreground">
        {t("With Google, Apple or a code we send to your email.")}
      </p>
    </StepPage>
  );
}
