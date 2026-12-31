import { SchoolOnly } from "@/components/app/school-only";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { InviteLeaders } from "@/components/town/invite-leaders";
import { canAddSchools } from "@/lib/can-open";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { SCHOOLS_PATH, getInviteLeadersPath } from "@/lib/town-paths";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { getTownStart } from "@zoonk/core/schools/town/get-town";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/schools/invite">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who runs each school?") };
}

async function Leaders({ searchParams, town }: Pick<Props, "searchParams"> & { town: MySchool }) {
  const [t, search, start] = await Promise.all([
    getExtracted(),
    searchParams,
    getTownStart(town.id).then(readyOrMissing),
  ]);

  return start.waiting.length > 0 ? (
    <InviteLeaders
      only={readId(search.school)}
      schools={start.waiting}
      town={town}
      townId={town.id}
    />
  ) : (
    <p className="text-muted-foreground text-sm" role="status">
      {t("Every school has somebody.")}
    </p>
  );
}

export default async function InviteLeadersPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: SCHOOLS_PATH, label: t("Schools") }}
      title={t("Who runs each school?")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={canAddSchools} next={getInviteLeadersPath()}>
          {({ school }) => <Leaders searchParams={searchParams} town={school} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
