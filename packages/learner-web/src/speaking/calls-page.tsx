import { listCalls } from "@zoonk/core/language/conversations/list-calls";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { redirect } from "../i18n/navigation";
import { MENU_URLS } from "../lib/menu-urls";
import { CallsClient } from "./calls-client";

export async function getCallsMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your calls") };
}

async function CallsContent() {
  const [language, result] = await Promise.all([lang(), listCalls()]);

  if (result.status !== "ready" || result.history.items.length === 0) {
    return redirect({ href: MENU_URLS.speaking, locale: language });
  }

  return (
    <CallsClient
      goalId={result.goalId}
      history={result.history}
      // “Show more” continues from this page's last call, so a new first call starts the list over.
      key={result.history.items[0]?.conversationId}
    />
  );
}

async function CallsSkeleton() {
  const t = await getExtracted();

  return (
    <DetailSkeleton
      aside={false}
      bar={
        <LearnPageBar
          back={{ href: MENU_URLS.speaking, label: t("Speaking") }}
          title={t("Your calls")}
        />
      }
      title={t("Your calls")}
    />
  );
}

export function CallsPage() {
  return (
    <Suspense fallback={<CallsSkeleton />}>
      <CallsContent />
    </Suspense>
  );
}
