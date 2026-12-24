import { FreshVisit } from "@/components/app/fresh-visit";
import { ChapterChoice } from "@/components/library/chapter-choice";
import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH } from "@/lib/library-paths";
import { getMyPlace } from "@/lib/my-company";
import { getLibraryChapter } from "@/lib/my-library";
import { getWritingCost } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/library/[chapter]">;

async function readChapter({ params }: Pick<Props, "params">) {
  const { chapter: chapterId, company } = await params;
  return getLibraryChapter({ chapterId, company });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, seen] = await Promise.all([getExtracted(), readChapter({ params })]);

  return {
    title:
      seen.status === "ready"
        ? seen.data.chapter.title
        : t({
            description: "[lesson-course] A company's course of lessons.",
            id: "lessonCourse",
            message: "Course",
          }),
  };
}

async function getBack({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return {
    href: getCompanyPath(company, LIBRARY_PATH),
    label: t({
      description: "The page of the courses zoonk.com has, for a company to give.",
      message: "Zoonk’s courses",
    }),
  };
}

async function Chapter({ params }: Pick<Props, "params">) {
  const [back, { address, leads, role }] = await Promise.all([
    getBack({ params }),
    getMyPlace({ params, place: "courses" }),
  ]);

  const [seen, cost] = await Promise.all([
    readChapter({ params }).then(readyOrMissing),
    getWritingCost(address).then(readyOrMissing),
  ]);

  const { chapter, course } = seen;

  return (
    <PlaceChildPage
      back={back}
      subtitle={course.title === chapter.title ? undefined : course.title}
      title={chapter.title}
    >
      <FreshVisit>
        <ChapterChoice
          company={address}
          cost={cost}
          mayGive={leadsPeople({ leads, role })}
          seen={seen}
        />
      </FreshVisit>
    </PlaceChildPage>
  );
}

async function ChapterOnItsWay({ params }: Pick<Props, "params">) {
  return (
    <PlaceChildPage back={await getBack({ params })} title={<PendingTitle />}>
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function LibraryChapterPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <ChapterOnItsWay params={params} />
        </Suspense>
      }
    >
      <Chapter params={params} />
    </Suspense>
  );
}
