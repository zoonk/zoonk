import { VisitedLesson, getVisitedLessonMetadata } from "@/components/visited-lesson";
import { type Metadata } from "next";

type Props = PageProps<"/[host]/[lang]/lessons/[courseSlug]/[lessonSlug]">;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return getVisitedLessonMetadata(params);
}

export default function LessonPage({ params }: Props) {
  return <VisitedLesson params={params} />;
}
