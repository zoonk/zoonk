import { SignInGate } from "@/components/app/sign-in-gate";
import { FaceHeader } from "@/components/class/face-header";
import { ChildParts } from "@/components/family/child-parts";
import { ComingDays, TodayMark } from "@/components/family/child-section";
import { SchoolLine } from "@/components/family/school-line";
import { getChildPath } from "@/lib/family-paths";
import { mustBeId } from "@/lib/must-be-id";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/children/[personId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

async function Child({ params }: Pick<Props, "params">) {
  const [t, { personId }] = await Promise.all([getExtracted(), params]);

  mustBeId(personId);

  const [children, mine] = await Promise.all([getChildren(), getMySchools()]);

  if (children.status === "signedOut") {
    return <SignInGate next={getChildPath(personId)} />;
  }

  const child =
    children.status === "ready" ? children.data.find(({ id }) => id === personId) : undefined;

  if (!child) {
    notFound();
  }

  const school = mine?.schools.find(({ id }) => id === child.schoolId);

  const timeZone = school?.timeZone ?? "UTC";

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      className="gap-10"
      header={
        <FaceHeader
          initials={child.initials}
          name={child.name}
          readout={<TodayMark timeZone={timeZone} today={child.today} />}
        >
          <SchoolLine className={child.className} school={school} />
        </FaceHeader>
      }
      measure="column"
    >
      <ComingDays child={child} />
      <ChildParts child={child} timeZone={timeZone} />
    </PlaceChildPage>
  );
}

function ChildSkeleton({ label }: { label: string }) {
  return (
    <PlaceChildPage
      back={{ href: "/today", label }}
      className="gap-10"
      measure="column"
      title={<PendingTitle />}
    >
      <div aria-hidden="true" className="flex flex-col gap-4">
        <Skeleton className="h-11 w-48 rounded-lg" />
        <Skeleton className="h-28 rounded-lg" />
      </div>
    </PlaceChildPage>
  );
}

export default async function ChildPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<ChildSkeleton label={t("Today")} />}>
      <Child params={params} />
    </Suspense>
  );
}
