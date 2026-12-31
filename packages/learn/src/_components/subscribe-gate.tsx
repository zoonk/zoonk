"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { cn } from "@zoonk/ui/lib/utils";
import { DocumentLink, PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { EnterLink } from "./enter-button";
import { useGateTitle } from "./gate-title";
import { TaskActions } from "./task-layout";

type GateLink = (props: { children: ReactNode; className?: string; href: string }) => ReactNode;

/** A line that counts down shows each tick, while a screen reader hears `said` in its place. */
export function SaidLine({ line, said }: { line: ReactNode; said?: string }) {
  if (said === undefined) {
    return line;
  }

  return (
    <>
      <span aria-hidden="true" className="tabular-nums">
        {line}
      </span>
      <span className="sr-only">{said}</span>
    </>
  );
}

export function GateWords({
  line,
  provisional,
  said,
  title,
}: {
  line?: ReactNode;
  provisional?: boolean;
  said?: string;
  title?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5" data-slot="gate-words">
      {title && <p className="text-sm font-medium">{title}</p>}
      {line && (
        <p className={cn("text-muted-foreground text-sm", provisional && "invisible")}>
          <SaidLine line={line} said={said} />
        </p>
      )}
    </div>
  );
}

/** The one action that leads to paying. `link` is the host's own outside the app's frame. */
export function SubscribeAction({
  href,
  link: Link,
  size = "sm",
}: {
  href: string;
  link: GateLink;
  size?: "lg" | "sm";
}) {
  const t = useExtracted();

  return (
    <Link className={buttonVariants({ size, variant: "outline" })} href={href}>
      {t("Subscribe")}
    </Link>
  );
}

/**
 * Where a learner tried something that needs a subscription, in place of what they asked for:
 * what stopped as the title, at most one line, and "Subscribe". Nothing announces it before the try.
 */
export function SubscribeGate({
  action,
  children,
  className,
  isLimit = false,
  provisional,
  title,
}: {
  /** A second way on that isn't paying, such as "See plan". */
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** The title says a limit was reached, which is as true where no subscription is sold. */
  isLimit?: boolean;
  provisional?: boolean;
  /** None where the screen's own title already says what stopped. */
  title?: string;
}) {
  const routes = useLearnRoutes();
  const gateTitle = useGateTitle();

  return (
    <div
      className={cn("flex flex-col items-start gap-2", className)}
      data-slot="subscribe-gate"
      role="status"
    >
      {(title || children) && (
        <GateWords
          line={children}
          provisional={provisional}
          title={title && !isLimit ? gateTitle(title) : title}
        />
      )}

      <div className="flex flex-wrap gap-2 empty:hidden">
        {routes.upgrade && <SubscribeAction href={routes.upgrade} link={LearnLink} />}
        {action}
      </div>
    </div>
  );
}

/** The gate as a screen: its words are the screen's, and this is the bar's main action. */
export function SubscribeMainAction() {
  return (
    <TaskActions>
      <SubscribeMainLink />
    </TaskActions>
  );
}

/**
 * Subscribe as a bar's main action, for a row that holds other actions too. A host that sells no
 * subscription leads back to Learn, so the bar still has a way on.
 */
export function SubscribeMainLink({ size }: { size?: "lg" | "xl" }) {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return routes.upgrade ? (
    <EnterLink href={routes.upgrade} size={size}>
      {t("Subscribe")}
    </EnterLink>
  ) : (
    <EnterLink href={routes.learn} size={size}>
      {t("Back")}
    </EnterLink>
  );
}

/** The sign-up gate's one action, as a bar's main action. `href` comes back to where the guest was. */
export function SignUpMainLink({
  href,
  onClick,
  size,
}: {
  href?: string;
  onClick?: () => void;
  size?: "lg" | "xl";
}) {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return (
    <EnterLink
      data-sign-up=""
      href={href ?? routes.signUp}
      link={DocumentLink}
      onClick={onClick}
      size={size}
    >
      {t("Create a free account")}
    </EnterLink>
  );
}

/** Beside `SignUpMainLink`, for a guest whose account is already made: logging in brings this plan into it. */
export function LogInLink({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <PendingLink className={QUIET_ACTION_LINK_CLASS} href={href}>
      {t("Log in")}
    </PendingLink>
  );
}

/** A guest's two ways into an account, for a bar with no other action beside its main one. */
export function SignUpLinks({ href }: { href?: string }) {
  const routes = useLearnRoutes();
  const signUpHref = href ?? routes.signUp;

  return (
    <>
      <LogInLink href={signUpHref} />
      <SignUpMainLink href={signUpHref} />
    </>
  );
}

export function SignUpMainAction() {
  return (
    <TaskActions>
      <SignUpLinks />
    </TaskActions>
  );
}
