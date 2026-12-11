import { MockChooserClient } from "@/app/[lang]/mock/mock-chooser-client";
import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { redirect } from "@/i18n/navigation";
import { getMockOptions } from "@zoonk/core/exams/mocks/get-mock-options";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LearnNoGoal } from "../../_components/learn-no-goal";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("An extra mock exam") };
}

/**
 * `label` is the exam page's title, the exam's name, so the way back names the page it returns to.
 * `listed` only where the sidebar lists the page: with an exam goal, and the placeholder, which
 * can't know.
 */
async function ChooserBar({ label, listed = false }: { label?: string; listed?: boolean }) {
  const t = await getExtracted();

  return (
    <LearnPageBar
      back={{ href: "/exam", label }}
      listed={listed ? "learner" : undefined}
      title={t("An extra mock exam")}
    />
  );
}

async function MockChooserContent() {
  // The root param, not `params`: a prefetch warms its caches with `params` still pending.
  const [locale, result] = await Promise.all([lang(), getMockOptions()]);

  if (result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<ChooserBar label={t("Your exam")} />}
        description={t("Mock exam, timed like the real one")}
        next="/mock/new"
        title={t("Take a mock exam")}
      />
    );
  }

  if (result.status !== "ready") {
    redirect({ href: "/today", locale });
    return null;
  }

  const { view } = result;

  // One at a time: a mock left running is where the learner goes on.
  if (view.running) {
    redirect({ href: `/mock/${view.running.id}`, locale });
  }

  if (view.options.length === 0) {
    redirect({ href: "/exam", locale });
  }

  return (
    <MockChooserClient
      bar={<ChooserBar label={view.examName} listed />}
      goalId={view.goalId}
      view={view}
    />
  );
}

async function MockChooserSkeleton() {
  const t = await getExtracted();
  return <DetailSkeleton bar={<ChooserBar listed />} bottomBar title={t("An extra mock exam")} />;
}

export default function MockChooserPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/mock/new/page.tsx" />
      <Suspense fallback={<MockChooserSkeleton />}>
        <MockChooserContent />
      </Suspense>
    </>
  );
}
