import { Suspense } from "react";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { type RouteProps } from "../i18n/route-props";
import { SubjectData } from "./subject-data";
import { SubjectPage } from "./subject-page";

type Props = RouteProps<"subject">;

async function DirectSubject(props: Props) {
  const { subject } = await props.params;

  return (
    <SubjectData subjectKey={decodeURIComponent(subject)}>
      <SubjectPage {...props} />
    </SubjectData>
  );
}

export function DirectSubjectPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <DirectSubject {...props} />
    </Suspense>
  );
}
