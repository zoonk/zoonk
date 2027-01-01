import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassWays } from "@/components/keys/class-ways";
import { EachStudent } from "@/components/keys/each-student";
import { KeysMissing } from "@/components/keys/keys-missing";
import { canChangeRules } from "@/lib/can-open";
import { getClassKeysPath, getStudentKeysPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getClassKeys } from "@zoonk/core/schools/keys/get-class-keys";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = {
  params: Promise<{ classId: string }>;
  /** Every student with their own number and pictures, or what the whole class logs in with. */
  shows: "students" | "ways";
};

export async function getKeysTitle(shows: Props["shows"]): Promise<string> {
  const t = await getExtracted();

  return shows === "ways"
    ? t("How students log in")
    : t({
        description:
          "Opens each student's own number and the pictures they log in with, which go with their class's code.",
        message: "Their numbers and pictures",
      });
}

async function Keys({ params, shows }: Props) {
  const [{ classId }, title, ways] = await Promise.all([
    params,
    getKeysTitle(shows),
    getKeysTitle("ways"),
  ]);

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
