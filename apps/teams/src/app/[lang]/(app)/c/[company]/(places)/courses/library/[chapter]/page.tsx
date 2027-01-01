import { FreshVisit } from "@/components/app/fresh-visit";
import { findPicture } from "@/components/library/find-picture";
import { LibraryCourse, type PickedChapters } from "@/components/library/library-course";
import { ThingHead } from "@/components/look/thing-head";
import { getCompanyPath } from "@/lib/company-paths";
import { readDraft } from "@/lib/draft-param";
import { LIBRARY_PATH, PART_PARAM } from "@/lib/library-paths";
import { getMyPlace } from "@/lib/my-company";
import { getLibraryCourse } from "@/lib/my-library";
import { getWritingCost } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getVisit } from "@/lib/visit";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/library/[chapter]">;

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readCourse({ params }: Pick<Props, "params">) {
  const { chapter: chapterId, company } = await params;

  const [seen, cost] = await Promise.all([
    getLibraryCourse({ chapterId, company }),
    getWritingCost({ company }),
  ]);

  return { cost, seen };
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readCourse({ params })]);

  return {
    title:
      seen.status === "ready"
        ? seen.data.course.title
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

async function findPicked({
  chapter,
  part,
}: {
  chapter: { id: string; title: string } | undefined;
  part: string | string[] | undefined;
}): Promise<PickedChapters | null> {
  if (!chapter || (part !== "chapter" && part !== "tried")) {
    return null;
  }

  const tried = part === "tried" ? (await getVisit())?.tried : null;

  return tried?.kind === "library" && tried.chapterIds.includes(chapter.id)
    ? { chapterIds: tried.chapterIds, title: tried.title }
    : { chapterIds: [chapter.id], title: chapter.title };
}

async function Course({ params, searchParams }: Props) {
  const [{ chapter: chapterId }, back, { address, leads, role }, answers, asked] =
    await Promise.all([
      params,
      getBack({ params }),
      getMyPlace({ params, place: "courses" }),
      readCourse({ params }),
      searchParams,
    ]);

  const cost = readyOrMissing(answers.cost);
  const seen = readyOrMissing(answers.seen);

  const picked = await findPicked({
    chapter: seen.chapters.find(({ id }) => id === chapterId),
    part: asked[PART_PARAM],
  });

  return (
    <PlaceChildPage
      back={back}
      header={
        <ThingHead
          ground="learn"
          picture={seen.chapters.map((chapter) => findPicture(chapter)).find(Boolean) ?? null}
          title={seen.course.title}
        />
      }
    >
      <FreshVisit>
        <LibraryCourse
          company={address}
          cost={cost}
          insteadOf={readDraft(asked)}
          mayGive={leadsPeople({ leads, role })}
          opensOn={picked}
          seen={seen}
        />
      </FreshVisit>
    </PlaceChildPage>
  );
}

export default function LibraryCoursePage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Course {...props} />
    </Suspense>
  );
}
