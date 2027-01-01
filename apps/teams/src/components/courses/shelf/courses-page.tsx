import { CompanyRootPage } from "@/components/app/company-page";
import { CourseField } from "@/components/courses/need/course-field";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany, getMyPlace } from "@/lib/my-company";
import { getPlaces, runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { CoursesMenu } from "./courses-menu";
import { readShelf } from "./read-shelf";
import { type ShelfTab, ShelfTabs } from "./shelf-tabs";

type Params = Promise<{ company: string }>;

export type Shelved = { company: string; isClosed: boolean };

const COVERS = [0, 1, 2, 3, 4];

function ShelfSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {COVERS.map((cover) => (
        <Skeleton className="aspect-3/2 rounded-xl" key={cover} />
      ))}
    </div>
  );
}

async function Menu({ params }: { params: Params }) {
  const mine = await getMyCompany(params);

  return (
    mine &&
    mine.role !== "learns" &&
    !mine.isClosed && <CoursesMenu company={mine.address} hasSettings={runsCompany(mine)} />
  );
}

async function Tabs({ company, params, tab }: { company: string; params: Params; tab: ShelfTab }) {
  const { items } = await readShelf({ company, params });
  return <ShelfTabs company={company} current={tab} yours={items.length} />;
}

async function Content({
  children,
  params,
  tab,
}: {
  children: (shelved: Shelved) => React.ReactNode;
  params: Params;
  tab: ShelfTab;
}) {
  const mine = await getMyCompany(params);

  // Theirs is on Home, where a link from before leads.
  if (mine && !getPlaces(mine).includes("courses")) {
    redirect({ href: getCompanyPath(mine.address), locale: await getAppLocale() });
  }

  const { address, isClosed, role } = await getMyPlace({ params, place: "courses" });
  const writes = role !== "learns";

  // Zoonk's courses and the documents are for whoever makes courses.
  if (!writes && tab !== "yours") {
    return missing();
  }

  return (
    <>
      {/* First, so they stay where they are from one shelf to the next: only the courses' have the field. */}
      {writes && (
        <Suspense fallback={<div className="h-7.5" />}>
          <Tabs company={address} params={params} tab={tab} />
        </Suspense>
      )}
      {writes && !isClosed && tab !== "documents" && <CourseField company={address} />}
      <Suspense fallback={<ShelfSkeleton />}>{children({ company: address, isClosed })}</Suspense>
    </>
  );
}

/** The one page of Courses, whichever of its shelves is open. */
export async function CoursesPage({
  children,
  params,
  tab,
}: {
  children: (shelved: Shelved) => React.ReactNode;
  params: Params;
  tab: ShelfTab;
}) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      action={
        <Suspense>
          <Menu params={params} />
        </Suspense>
      }
      title={t("Courses")}
    >
      <Suspense fallback={<ShelfSkeleton />}>
        <Content params={params} tab={tab}>
          {children}
        </Content>
      </Suspense>
    </CompanyRootPage>
  );
}
