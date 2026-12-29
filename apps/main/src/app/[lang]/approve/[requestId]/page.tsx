import { AccountActions, AccountContent, AccountFrame } from "@/components/account/account-frame";
import { getBrandActionRequest } from "@zoonk/core/brands/approvals/brand-action-approval";
import { getSession } from "@zoonk/core/users/get-session";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlanPrices } from "@zoonk/learner-web/brands/plan-prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { loginHref } from "@zoonk/learner-web/lib/auth/login-href";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ApprovalHeading, ApprovalSkeleton } from "../_components/approval-heading";
import { MissingApproval } from "../_components/missing-approval";
import { ActionDecision } from "./action-decision";
import { getActionWords, getProblemWords } from "./action-words";

type Props = PageProps<"/[lang]/approve/[requestId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Confirm it’s you") };
}

async function Ended({ returnTo, title }: { returnTo: string; title: string }) {
  const t = await getExtracted();

  return (
    <>
      <AccountContent>
        <h1 className="text-title text-balance">{title}</h1>
      </AccountContent>
      <AccountActions>
        <EnterLink href={returnTo} link={PendingLink}>
          {t("Go back")}
        </EnterLink>
      </AccountActions>
    </>
  );
}

async function Request({ params }: Props) {
  const { requestId } = await params;
  const session = await getSession();

  const [request, t] = await Promise.all([getBrandActionRequest(requestId), getExtracted()]);

  if (request.status === "unauthorized") {
    const locale = await getAppLocale();
    redirect({ href: loginHref({ locale, next: `/approve/${requestId}` }), locale });
  }

  if (!("returnTo" in request) || !session) {
    return <MissingApproval person={session?.user ?? null} />;
  }

  if (request.status !== "ready") {
    const title =
      request.status === "refused"
        ? await getProblemWords(request.problem)
        : { done: t("This is done"), running: t("This is already on its way") }[request.status];

    return (
      <AccountFrame person={session.user}>
        <Ended returnTo={request.returnTo} title={title} />
      </AccountFrame>
    );
  }

  const { action, company, hasPasskey, returnTo, reviewed, via } = request;
  const words = await getActionWords(action);

  return (
    <AccountFrame person={session.user}>
      <ActionDecision
        cancelHref={returnTo}
        hasPasskey={hasPasskey}
        person={session.user}
        target={{ requestId, reviewed }}
      >
        <ApprovalHeading company={company} title={words.title}>
          {words.subject && <p className="font-medium wrap-anywhere">{words.subject}</p>}
          {words.after && <p>{words.after}</p>}
          {via && (
            <p className="text-muted-foreground text-sm">
              {t("Prepared by {tool}", { tool: via })}
            </p>
          )}
        </ApprovalHeading>
        {words.prices && <PlanPrices {...words.prices} />}
      </ActionDecision>
    </AccountFrame>
  );
}

export default function ApproveActionPage(props: Props) {
  return (
    <Suspense
      fallback={
        <AccountFrame person={null}>
          <ApprovalSkeleton />
        </AccountFrame>
      }
    >
      <Request {...props} />
    </Suspense>
  );
}
