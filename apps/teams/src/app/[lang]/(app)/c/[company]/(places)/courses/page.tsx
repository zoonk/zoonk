import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { FreshVisit } from "@/components/app/fresh-visit";
import { CompanyCourses } from "@/components/courses/company-courses";
import { MyCourses } from "@/components/given/my-courses";
import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import { CertificatesRow } from "@/components/required/certificates-row";
import { getMyPlace } from "@/lib/my-company";
import { getMyCourses } from "@/lib/my-learning";
import { leadsPeople } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { BookOpenIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Courses") };
}

async function Courses({ params }: Pick<Props, "params">) {
  const [t, { address, isClosed, leads, role }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "courses" }),
  ]);

  const seen = await getMyCourses(address);

  if (seen.status !== "ready") {
    return missing();
  }

  const { given, open, saved } = seen.data;
  const isEmpty = given.length + open.length + saved.length === 0;
  const writes = role !== "learns";

  return (
    <>
      {writes && (
        <CompanyCourses
          canStart={!isClosed}
          company={address}
          seesProgress={leadsPeople({ leads, role })}
        />
      )}
      {!isEmpty && (
        <FreshVisit>
          <MyCourses company={address} {...seen.data} />
        </FreshVisit>
      )}
      {isEmpty && !writes && <EmptyPlace icon={BookOpenIcon} title={t("No courses yet")} />}
      <CertificatesRow company={address} />
      <OwnZoonkRow />
    </>
  );
}

export default async function CoursesPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage title={t("Courses")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Courses params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
