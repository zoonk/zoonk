import { hasSessionCookie } from "@zoonk/auth/cookies";
import { getLearnerSession, needsSiteConsent } from "@zoonk/core/users/get-session";
import { AccountAskMark } from "@zoonk/learn/_components/account-ask";
import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { LogInLink } from "@zoonk/learn/_components/subscribe-gate";
import { TaskStopMessage } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAppLocale } from "../i18n/locale";
import { Link, getPathname } from "../i18n/navigation";
import { type AppHref, getLoginPath } from "../lib/auth/login-href";
import { LearnerProvider } from "./learn/learner-provider";
import { LearnerDocumentLink } from "./learner-document-link";

type Gate = {
  kind: "account" | "ended" | "login";
  /** The login page's localized path, coming back to the gated page. */
  login: string;
};

/**
 * A guest is asked for an account; a browser whose session ended is told so, since its plan is still
 * there. Someone logged in who hasn't said yes to a company goes straight to where it's asked.
 */
async function readGate({ ended, next }: { ended?: boolean; next: AppHref }): Promise<Gate> {
  const session = await getLearnerSession();
  const locale = await getAppLocale();
  const login = getLoginPath({ locale, next });

  if (!session && (await needsSiteConsent())) {
    // Not through the login, which would swap this account for the one zoonk.com last logged in.
    const query = new URLSearchParams({ next: getPathname({ href: next, locale }) });
    redirect(`/api/site-login?${query.toString()}`);
  }

  if (session?.user.isAnonymous) {
    return { kind: "account", login };
  }

  const isEnded = ended ?? (!session && hasSessionCookie(await cookies()));
  return { kind: isEnded ? "ended" : "login", login };
}

async function getGateWords(gate: Gate): Promise<{ description?: string; title: string }> {
  const t = await getExtracted();

  return {
    account: {
      description: t({
        description:
          "Under the title, for a guest: what they had before keeps going once they create an account.",
        message: "Your plan and progress come with you.",
      }),
      title: t("Create an account to use this page"),
    },
    ended: {
      description: t({
        description:
          'Under "You\'ve been logged out". Their plan is still saved; logging in shows it again.',
        message: "Log in to get back to your plan.",
      }),
      title: t({
        description:
          "Title on a page that needs an account, once the learner is logged out of Zoonk. Not about a study session, which the app also calls a session.",
        message: "You’ve been logged out",
      }),
    },
    login: { title: t("Log in to continue") },
  }[gate.kind];
}

/**
 * On a computer the bar's ways in sit in its end corner, so a gate that is the page's whole content
 * is centered in the bar's width, as a not-found message is.
 */
const GATE_UNDER_BAR_CLASS =
  "lg:items-center lg:justify-center lg:text-center lg:*:data-[slot=empty-header]:items-center";

async function GateMessage({ className, gate }: { className?: string; gate: Gate }) {
  const words = await getGateWords(gate);

  return (
    <Empty className={className} data-account-ask>
      <AccountAskMark />
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LockIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{words.title}</h2>
        </EmptyTitle>
        {words.description && <EmptyDescription>{words.description}</EmptyDescription>}
      </EmptyHeader>
    </Empty>
  );
}

/** A gate that is a page's whole content under its title: what it says, and its ways in in the bar. */
export async function AuthGate({ next }: { next: AppHref }) {
  const gate = await readGate({ next });

  return (
    <>
      <GateMessage className={cn("flex-1", GATE_UNDER_BAR_CLASS)} gate={gate} />
      <GateBar gate={gate} />
    </>
  );
}

/** `AuthGate` in two parts, for a frame that places its own bar, as onboarding's does. */
export async function AuthGateWords({ next }: { next: AppHref }) {
  return <GateMessage gate={await readGate({ next })} />;
}

export async function AuthGateBar({ next }: { next: AppHref }) {
  return <GateBar gate={await readGate({ next })} />;
}

/** A task's gate, in the task's own frame: its ✕ leaves for the home page, as its not-found does. */
export async function AuthGateScreen({ next }: { next: AppHref }) {
  const gate = await readGate({ next });
  const words = await getGateWords(gate);

  return (
    <LearnerProvider>
      <TaskFrame exitHref="/" exitToApp footer={<GateActions gate={gate} />}>
        <div className="flex flex-1 flex-col gap-6 pt-4 pb-8" data-account-ask>
          <AccountAskMark />
          <TaskStopMessage
            description={words.description}
            heading="h1"
            icon={<LockIcon aria-hidden="true" />}
            title={words.title}
          />
        </div>
      </TaskFrame>
    </LearnerProvider>
  );
}

export function GatedPage({
  children,
  description,
  title,
}: {
  children: React.ReactNode;
  description?: string;
  title: string;
}) {
  return (
    <Page>
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{title}</PageTitle>
          {description && <PageSubtitle>{description}</PageSubtitle>}
        </PageHeaderContent>
      </PageHeader>

      {children}
    </Page>
  );
}

/** A whole page's gate: its ways in are the bottom bar's. */
function GateBar({ gate }: { gate: Gate }) {
  return (
    <BottomBar>
      <GateActions gate={gate} />
    </BottomBar>
  );
}

/** The gate's ways in, as a bar's row: a page's bottom bar or a task's. */
async function GateActions({ gate }: { gate: Gate }) {
  const t = await getExtracted();

  return (
    <BottomBarActions>
      {gate.kind === "login" && (
        <Link className={QUIET_ACTION_LINK_CLASS} href="/start">
          {t("Build my plan")}
        </Link>
      )}

      {gate.kind === "account" && <LogInLink href={gate.login} />}

      <LearnerDocumentLink href={gate.login}>
        {gate.kind === "account" ? t("Create a free account") : t("Log in")}
      </LearnerDocumentLink>
    </BottomBarActions>
  );
}

export async function AuthGatePage({
  description,
  ended,
  next,
  title,
}: {
  description?: string;
  ended?: boolean;
  next: AppHref;
  title: string;
}) {
  const gate = await readGate({ ended, next });
  const words = await getGateWords(gate);

  return (
    // One line at most: the gate's own, or else the page's.
    <GatedPage description={words.description ? undefined : description} title={title}>
      <GateMessage className={GATE_UNDER_BAR_CLASS} gate={gate} />

      <GateBar gate={gate} />
    </GatedPage>
  );
}
