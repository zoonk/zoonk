import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassWays } from "@/components/keys/class-ways";
import { EachStudent } from "@/components/keys/each-student";
import { KeysMissing } from "@/components/keys/keys-missing";
import { StudentKeysTitle } from "@/components/keys/student-keys-title";
import { canChangeRules } from "@/lib/can-open";
import { getClassKeysPath, getStudentKeysPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getClassKeys } from "@zoonk/core/schools/keys/get-class-keys";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = {
  params: Promise<{ classId: string }>;
  /** Every student with their own number and pictures, or what the whole class logs in with. */
  shows: "students" | "ways";
};

export async function generateKeysMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("How students log in") };
}

async function Keys({ params, shows }: Props) {
  const [{ classId }, t] = await Promise.all([params, getExtracted()]);
  const ways = t("How students log in");

  if (!isUuid(classId)) {
    notFound();
  }

  const answer = await getClassKeys({ classId });

  if (answer.status === "signedOut") {
    return (
      <SignInGate
        next={shows === "ways" ? getClassKeysPath(classId) : getStudentKeysPath(classId)}
      />
    );
  }

  const keys = readyOrMissing(answer);
  const { id: schoolId } = keys.school;
  const Shown = shows === "ways" ? ClassWays : EachStudent;
  const title = shows === "ways" ? ways : <StudentKeysTitle students={keys.students} />;

  return (
    <PlaceChildPage
      back={
        shows === "ways"
          ? { href: getClassPath(classId), label: keys.className }
          : { href: getClassKeysPath(classId), label: ways }
      }
      title={title}
    >
      {keys.missing ? (
        <KeysMissing
          canChange={canChangeRules(await getMyAreas({ schoolId }))}
          missing={keys.missing}
          schoolId={schoolId}
        />
      ) : (
        <Shown classId={classId} keys={keys} />
      )}
    </PlaceChildPage>
  );
}

export function KeysPage(props: Props) {
  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: "" }} title={<PendingTitle />}>
          <Skeleton className="h-14 w-64 rounded-lg" />
        </PlaceChildPage>
      }
    >
      <Keys {...props} />
    </Suspense>
  );
}
