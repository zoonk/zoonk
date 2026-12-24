import { FreshVisit } from "@/components/app/fresh-visit";
import { type Found, NewCourse } from "@/components/courses/new-course";
import { getCompanyPath } from "@/lib/company-paths";
import { getDocuments, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { DOCUMENT_PARAM } from "@/lib/training-paths";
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

/** The course somebody saw for a sentence before they had a company, with the lessons it showed. */
async function findPlanned(): Promise<{ found: Found; need: string } | null> {
  const visit = await getVisit();

  if (visit?.tried.kind !== "plan" || visit.tried.lessons.length === 0) {
    return null;
  }

  const { need } = visit;
  const { lessons, title } = visit.tried;

  const found: Found = {
    sorted: { chapters: [], language: null, law: null, title, way: "own" },
    words: [need, ...lessons.map((lesson) => `- ${lesson}`)].join("\n"),
  };

  return { found, need };
}

async function Start({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ company }, asked] = await Promise.all([params, searchParams]);

  const [cost, documents, planned] = await Promise.all([
    getWritingCost(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
    findPlanned(),
  ]);

  const readable = documents
    .filter(({ problem }) => problem === null)
    .map(({ id, title }) => ({ id, title }));

  return (
    <FreshVisit>
      <NewCourse
        company={company}
        cost={cost}
        documents={readable}
        picked={readable.find(({ id }) => id === asked[DOCUMENT_PARAM])}
        planned={planned}
      />
    </FreshVisit>
  );
}

async function NewCoursePart({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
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

export default function NewCoursePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <NewCoursePart params={params} searchParams={searchParams} />
    </Suspense>
  );
}
