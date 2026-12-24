import { type Found, NewCourse } from "@/components/courses/new-course";
import { getCompanyPath } from "@/lib/company-paths";
import { getDocuments, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { NEED_PARAM } from "@/lib/site-paths";
import { getVisit } from "@/lib/visit";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/new">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("New course") };
}

/** The course somebody saw for the same sentence before they had a company, with the lessons it showed. */
async function findPlanned(need: string): Promise<Found | null> {
  const visit = need ? await getVisit() : null;

  if (visit?.need !== need || visit.tried.kind !== "plan" || visit.tried.lessons.length === 0) {
    return null;
  }

  const { lessons, title } = visit.tried;

  return {
    sorted: { chapters: [], language: null, law: null, title, way: "own" },
    words: [need, ...lessons.map((lesson) => `- ${lesson}`)].join("\n"),
  };
}

async function Start({ params, searchParams }: Props) {
  const [{ company }, query] = await Promise.all([params, searchParams]);
  const typed = query[NEED_PARAM];
  const need = typeof typed === "string" ? typed : "";

  const [cost, documents, found] = await Promise.all([
    getWritingCost(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
    findPlanned(need),
  ]);

  return (
    <NewCourse
      company={company}
      cost={cost}
      documents={documents
        .filter(({ problem }) => problem === null)
        .map(({ id, title }) => ({ id, title }))}
      found={found}
      need={need}
    />
  );
}

async function NewCoursePart({ params, searchParams }: Props) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      className="gap-10"
      title={t("New course")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Start params={params} searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function NewCoursePage(props: Props) {
  return (
    <Suspense fallback={null}>
      <NewCoursePart {...props} />
    </Suspense>
  );
}
