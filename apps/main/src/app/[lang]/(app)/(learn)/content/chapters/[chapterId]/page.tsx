import { getAllowance } from "@zoonk/core/entitlements/get-allowance";
import { getChapterMindMap } from "@zoonk/core/mind-maps/get-chapter-mind-map";
import { getChapterView } from "@zoonk/core/view-models/chapter/get-chapter-view";
import { getLanguageUnitView } from "@zoonk/core/view-models/language/get-language-unit-view";
import { getLanguageUnitsView } from "@zoonk/core/view-models/language/get-language-units-view";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { type TutorViewer } from "@zoonk/learner-web/components/learn/main-ask-tutor";
import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";
import { getTutorViewer } from "@zoonk/learner-web/lib/learn/tutor-viewer";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { isCurrentUnit } from "../../units/[chapterId]/current-unit";
import { UnitScreenClient } from "../../units/[chapterId]/unit-screen-client";
import { ChapterScreenClient } from "./chapter-screen-client";

type Props = PageProps<"/[lang]/content/chapters/[chapterId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Chapter") };
}

async function loadBack(from: string | string[] | undefined) {
  if (typeof from !== "string" || from.length === 0) {
    return null;
  }

  const result = await getPathSyllabusView();

  const subject =
    result.status === "ready" ? result.syllabus.subjects.find((item) => item.key === from) : null;

  return subject ? { href: `/plan/${subject.key}`, label: subject.shortName } : null;
}

/** Drawn here too, so a link to a unit as a chapter never redirects. */
async function UnitInPlace({ chapterId, tutor }: { chapterId: string; tutor: TutorViewer }) {
  const [unit, plan] = await Promise.all([
    getLanguageUnitView({ chapterId }),
    getPlanTabPathView(),
  ]);

  if (unit.status !== "ready") {
    return <LearnNotFound />;
  }

  return (
    <UnitScreenClient tutor={tutor} unit={unit.unit} upNext={isCurrentUnit({ chapterId, plan })} />
  );
}

async function ChapterBody({ params, searchParams }: Props) {
  const [{ chapterId }, { from }] = await Promise.all([params, searchParams]);

  const [result, tutor, language, back, mindMap, allowance] = await Promise.all([
    getChapterView({ chapterId }),
    getTutorViewer(),
    getLanguageUnitsView(),
    loadBack(from),
    getChapterMindMap({ chapterId }),
    getAllowance(),
  ]);

  if (result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <AuthGatePage
        description={t("A chapter of your plan, with its lessons and how far you are.")}
        next={{
          pathname: `/content/chapters/${chapterId}`,
          query: from === undefined ? "" : { from },
        }}
        title={t("Chapter")}
      />
    );
  }

  if (language.status === "ready") {
    return <UnitInPlace chapterId={chapterId} tutor={tutor} />;
  }

  if (result.status !== "ready") {
    return <LearnNotFound />;
  }

  return (
    <ChapterScreenClient
      back={back}
      chapter={result.chapter}
      mindMap={mindMap.status === "ready" ? mindMap.mindMap : null}
      plus={allowance?.tier === "plus"}
      tutor={tutor}
    />
  );
}

export default function ChapterPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <ChapterBody {...props} />
    </Suspense>
  );
}
