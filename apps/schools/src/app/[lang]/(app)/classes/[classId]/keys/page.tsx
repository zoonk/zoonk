import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassKeysScreen } from "@/components/keys/class-keys-screen";
import { KeysMissing } from "@/components/keys/keys-missing";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassKeys } from "@zoonk/core/schools/keys/get-class-keys";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/keys">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "How a class's students sign in.", message: "Logging in" }) };
}

async function Keys({ params }: Pick<Props, "params">) {
  const [t, { classId }] = await Promise.all([getExtracted(), params]);

  if (!isUuid(classId)) {
    notFound();
  }

  const answer = await getClassKeys({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={`/classes/${classId}/keys`} />;
  }

  const keys = readyOrMissing(answer);
  const { id: schoolId } = keys.school;

  return (
    <PlaceChildPage
      back={{ href: `/classes/${classId}`, label: keys.className }}
      measure="column"
      title={t({ description: "How a class's students sign in.", message: "Logging in" })}
    >
      {keys.missing ? (
        <KeysMissing
          canChange={canChangeRules(await getMyAreas({ schoolId }))}
          missing={keys.missing}
          schoolId={schoolId}
        />
      ) : (
        <ClassKeysScreen classId={classId} keys={keys} />
      )}
    </PlaceChildPage>
  );
}

function KeysSkeleton() {
  return (
    <PlaceChildPage back={{ href: "/today", label: "" }} measure="column" title={<PendingTitle />}>
      <Skeleton className="h-14 w-64 rounded-lg" />
    </PlaceChildPage>
  );
}

export default function ClassKeysPage({ params }: Props) {
  return (
    <Suspense fallback={<KeysSkeleton />}>
      <Keys params={params} />
    </Suspense>
  );
}
