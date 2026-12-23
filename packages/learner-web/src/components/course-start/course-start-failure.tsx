"use client";

import { SignUpMainLink, SubscribeMainLink } from "@zoonk/learn/_components/subscribe-gate";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useReportShownFailure } from "@zoonk/learn/_utils/use-report-shown-failure";
import { useGoalLimitText } from "@zoonk/learn/onboarding/goal-errors";
import { ONBOARDING_ACTION_LINK_CLASS } from "@zoonk/learn/onboarding/onboarding-frame";
import { BusyContent, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Link, getPathname } from "../../i18n/navigation";
import { useLearnerSite } from "../learn/learner-site";
import { getCourseStartRemedy } from "./course-start-remedy";
import { START_FAILURE_SLOT } from "./start-failure-slot";
import { type CourseStartFailure } from "./use-course-start";

function FailureAction({
  className,
  failure,
  onRetry,
  secondaryClassName,
}: {
  className: string;
  failure: CourseStartFailure;
  onRetry: () => void;
  secondaryClassName: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { upgradeHref } = useLearnerSite();
  const remedy = getCourseStartRemedy(failure);

  if (remedy === "signUp") {
    return (
      <PendingLink
        className={className}
        href={getPathname({ href: "/login", locale })}
        icon={<UserPlusIcon aria-hidden="true" />}
      >
        {t("Create a free account")}
      </PendingLink>
    );
  }

  if (remedy === "subscribe" || remedy === "upgrade") {
    return (
      <>
        {remedy === "upgrade" && (
          <Link className={secondaryClassName} href="/plan">
            {t("See plan")}
          </Link>
        )}
        {upgradeHref && (
          <Link className={className} href={upgradeHref}>
            {t("Subscribe")}
          </Link>
        )}
      </>
    );
  }

  if (!remedy) {
    return null;
  }

  return (
    <button className={className} onClick={onRetry} type="button">
      <BusyContent>{t("Try again")}</BusyContent>
    </button>
  );
}

export function CourseStartFailureNote({
  actionClassName,
  className,
  failure,
  onRetry,
  secondaryActionClassName,
  withActions = true,
}: {
  actionClassName?: string;
  className?: string;
  failure: CourseStartFailure | null;
  onRetry: () => void;
  secondaryActionClassName?: string;
  /** Off where the page's bar holds the way on (`CourseStartBlockedAction`). */
  withActions?: boolean;
}) {
  const t = useExtracted();
  const limitText = useGoalLimitText(failure?.status === "limitReached" ? failure : null);

  useReportShownFailure(failure?.status === "failed" ? "a course that didn't start" : null);

  if (!failure) {
    return null;
  }

  return (
    <div
      className={cn("flex max-w-md flex-col items-start gap-3", className)}
      data-slot={START_FAILURE_SLOT}
      role="alert"
    >
      <p className={cn("text-muted-foreground text-sm", limitText.hidden && "invisible")}>
        {failure.status === "limitReached" ? limitText.text : t("We couldn’t start this course.")}
      </p>

      <div className="flex flex-wrap gap-2 empty:hidden">
        {withActions && (
          <FailureAction
            className={actionClassName ?? buttonVariants({ variant: "outline" })}
            failure={failure}
            onRetry={onRetry}
            secondaryClassName={secondaryActionClassName ?? buttonVariants({ variant: "outline" })}
          />
        )}
      </div>
    </div>
  );
}

export function CourseStartBlockedAction({ failure }: { failure: CourseStartFailure }) {
  const t = useExtracted();

  if (getCourseStartRemedy(failure) === "signUp") {
    return <SignUpMainLink />;
  }

  return (
    <>
      {getCourseStartRemedy(failure) === "upgrade" && (
        <Link className={ONBOARDING_ACTION_LINK_CLASS.other} href="/plan">
          {t("See plan")}
        </Link>
      )}
      <SubscribeMainLink />
    </>
  );
}
