import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { CheckWork } from "@/components/work/check-work";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCheckPath, getGivenPath } from "@/lib/school-paths";
import { getAssignment, getToCheck } from "@zoonk/core/schools/work/get-class-work";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/given/[assignmentId]/check">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "[button] A teacher reads students' work.", message: "Check" }),
  };
}

async function Check({ params, searchParams }: Props) {
  const [{ assignmentId }, query] = await Promise.all([params, searchParams]);
  const personId = isUuid(query.for) ? query.for : undefined;

  const [given, toCheck] = await Promise.all([
    getAssignment({ assignmentId }),
    getToCheck({ assignmentId, personId }),
  ]);

  if (given.status === "signedOut") {
    return <SignInGate next={getCheckPath(assignmentId, personId)} />;
  }

  const { mayCheck, title } = readyOrMissing(given);
  const { items, prompt } = readyOrMissing(toCheck);

  if (!mayCheck) {
    notFound();
  }

  return (
    <CheckWork
      back={{ href: getGivenPath(assignmentId), label: title }}
      items={items}
      prompt={prompt}
    />
  );
}

export default async function CheckPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Check {...props} />
    </Suspense>
  );
}
