import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { SubjectData } from "../subject-data";
import { SubjectPage } from "../subject-page";

export const metadata: Metadata = { title: null };

type Props = PageProps<"/[lang]/plan/[subject]">;

async function DirectSubject(props: Props) {
  const { subject } = await props.params;

  return (
    <SubjectData subjectKey={decodeURIComponent(subject)}>
      <SubjectPage {...props} />
    </SubjectData>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <DirectSubject {...props} />
    </Suspense>
  );
}
