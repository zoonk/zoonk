import { CompanyLook } from "@/components/company-look";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getLessonDraft } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { DraftPlayer } from "@zoonk/editor/preview/draft-player";
import { CompanyLessonSkeleton } from "@zoonk/learner-web/company/company-lesson-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/lessons/[lessonId]/try">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Preview") };
}

async function Draft({ params }: Props) {
  const { lessonId } = await params;
  const { lesson } = readyOrMissing(await getLessonDraft({ id: lessonId }));
  const { draft, id, pictures } = lesson;

  if (!draft) {
    notFound();
  }

  return (
    <DraftPlayer draft={draft} exitHref={`/dashboard/lessons/${id}`} id={id} pictures={pictures} />
  );
}

export default function TryLessonPage(props: Props) {
  return (
    <CompanyLook>
      <Suspense fallback={<CompanyLessonSkeleton />}>
        <Draft {...props} />
      </Suspense>
    </CompanyLook>
  );
}
