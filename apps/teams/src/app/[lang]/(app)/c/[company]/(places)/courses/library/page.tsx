import { FreshVisit } from "@/components/app/fresh-visit";
import { LibrarySearch } from "@/components/library/library-search";
import { WhoRow } from "@/components/library/who-row";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/library">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of the courses zoonk.com has, for a company to give.",
    message: "Zoonk’s courses",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Library({ params, searchParams }: Props) {
  const [{ address, leads, role }, { subject }] = await Promise.all([
    getMyPlace({ params, place: "courses" }),
    searchParams,
  ]);

  const { today } = readyOrMissing(await getWhoLearnsAlone(address));
  const runs = role === "runs" || role === "owns";

  return (
    <>
      <FreshVisit>
        <LibrarySearch
          company={address}
          mayGive={leadsPeople({ leads, role })}
          subject={typeof subject === "string" ? subject : undefined}
          today={today}
        />
      </FreshVisit>
      <WhoRow company={address} mayChange={runs} />
    </>
  );
}

async function LibraryFrame({ params, searchParams }: Props) {
  const [t, title, { company }] = await Promise.all([getExtracted(), getTitle(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      className="gap-10"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Library params={params} searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function LibraryPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <LibraryFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}
