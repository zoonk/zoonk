import { MockChooserClient } from "@/app/[lang]/mock/mock-chooser-client";
import { getMockOptions } from "@zoonk/core/exams/mocks/get-mock-options";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { LearnNoGoal } from "@zoonk/learner-web/frame/learn-no-goal";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Mock exams") };
}

async function ChooserBar() {
  const t = await getExtracted();

  return (
    <LearnPageBar
      back={{ href: "/exam", label: t("Your exam") }}
      listed="learner"
      title={t("Mock exams")}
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
        bar={<ChooserBar />}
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

  return <MockChooserClient bar={<ChooserBar />} goalId={view.goalId} view={view} />;
}

async function MockChooserSkeleton() {
  const t = await getExtracted();
  return <DetailSkeleton bar={<ChooserBar />} bottomBar title={t("Mock exams")} />;
}

export default function MockChooserPage() {
  return (
    <Suspense fallback={<MockChooserSkeleton />}>
      <MockChooserContent />
    </Suspense>
  );
}
