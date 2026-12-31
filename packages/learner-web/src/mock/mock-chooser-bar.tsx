"use client";

import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { useExtracted } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { MENU_URLS } from "../lib/menu-urls";
import { isFromExam } from "../lib/mocks/mock-entry-hrefs";

function ChooserBar({ fromExam }: { fromExam: boolean }) {
  const t = useExtracted();

  return (
    <LearnPageBar
      back={
        fromExam ? { href: MENU_URLS.exam, label: t("Your exam") } : { href: MENU_URLS.practice }
      }
      listed="learner"
      title={t("Mock exams")}
    />
  );
}

function OriginBar() {
  return <ChooserBar fromExam={isFromExam(useSearchParams())} />;
}

/** Practice lists the mocks, and the exam's own page opens them too. */
export function MockChooserBar() {
  return (
    <Suspense fallback={<ChooserBar fromExam={false} />}>
      <OriginBar />
    </Suspense>
  );
}
