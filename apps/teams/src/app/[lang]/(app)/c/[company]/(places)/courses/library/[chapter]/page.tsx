import { FreshVisit } from "@/components/app/fresh-visit";
import { ChapterChoice } from "@/components/library/chapter-choice";
import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH } from "@/lib/library-paths";
import { getMyPlace } from "@/lib/my-company";
import { getLibraryChapter } from "@/lib/my-library";
import { getWritingCost } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/library/[chapter]">;

/** All of the page. The tab's name comes with it: whichever came first would hold back the other. */
async function readChapter({ params }: Pick<Props, "params">) {
  const { chapter: chapterId, company } = await params;

  const [seen, cost] = await Promise.all([
    getLibraryChapter({ chapterId, company }),
    getWritingCost(company),
  ]);

  return { cost, seen };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readChapter({ params })]);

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
  const [back, { address, leads, role }, answers] = await Promise.all([
    getBack({ params }),
    getMyPlace({ params, place: "courses" }),
    readChapter({ params }),
  ]);

  const cost = readyOrMissing(answers.cost);
  const seen = readyOrMissing(answers.seen);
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

export default function LibraryChapterPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Chapter params={params} />
    </Suspense>
  );
}
