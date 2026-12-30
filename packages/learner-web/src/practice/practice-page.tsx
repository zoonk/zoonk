import { getPractice } from "@zoonk/core/view-models/practice/get-practice";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Page } from "@zoonk/learn/_components/page";
import { PracticeHeader } from "@zoonk/learn/practice/practice-screen";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AuthGatePage } from "../components/auth-gate";
import { LearnNotFound } from "../frame/learn-not-found";
import { PracticeClient } from "./practice-client";

async function getPageName() {
  const t = await getExtracted();

  return t({
    description:
      "[noun] The name of the app's page that lists what to practice: mistakes, mock exams, calls and past lessons.",
    id: "practicePage",
    message: "Practice",
  });
}

export async function getPracticeMetadata(): Promise<Metadata> {
  return { title: await getPageName() };
}

async function PracticeContent() {
  const result = await getPractice();

  if (result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <AuthGatePage
        description={t("Your mistakes, past lessons and mind maps, to go back to anytime.")}
        next="/practice"
        title={await getPageName()}
      />
    );
  }

  return result.status === "ready" ? (
    <PracticeClient practice={result.practice} />
  ) : (
    <LearnNotFound />
  );
}

const ROWS = 3;

export function PracticeSkeleton() {
  return (
    <Page aria-busy="true" measure="column">
      <PracticeHeader />
      <ListGroup>
        {Array.from({ length: ROWS }, (_, index) => (
          <div className="flex h-11 items-center gap-3" key={index}>
            <Skeleton className="size-4 rounded-sm" />
            <Skeleton className="h-3.5 w-2/5 rounded-md" />
          </div>
        ))}
      </ListGroup>
    </Page>
  );
}

export function PracticePage() {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <PracticeContent />
    </Suspense>
  );
}
